"""
역할 탭 도구들의 서버 쪽 기능.

  DB 보기      표 목록 · 앞부분 행 · 읽기 전용 SQL (SELECT/WITH만, 읽기 전용 트랜잭션, 5초 제한)
  데이터 품질  칸마다 빈 값 비율 · 서로 다른 값 수 · 최소/최대 (큰 표는 표본)
  디자인 토큰  tokens.css(:root 변수) 또는 theme.json 읽기·저장
  프롬프트     ai/prompts/*.md 읽기·저장, {자리표시자} 찾기
  AI 시험·평가 서비스 백엔드의 AI 계약 API를 불러서 답·시간·mock 여부 기록, 평가 세트 채점
  문서 보기    docs/*.md
"""
from __future__ import annotations

import json
import os
import re
import time

from psycopg import sql as psql

from . import apitest, config, store

IDENT_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]{0,62}$")
READ_SQL_RE = re.compile(r"^\s*(select|with|explain)\b", re.I)
FORBID_SQL_RE = re.compile(r"\b(insert|update|delete|drop|alter|truncate|create|grant|revoke|copy|vacuum|call|do)\b", re.I)


# ------------------------------------------------------------------ DB 보기
def tables() -> list[dict]:
    rows = store.q("""
        SELECT c.table_schema AS schema, c.table_name AS table,
               json_agg(json_build_object('name', c.column_name, 'type', c.data_type) ORDER BY c.ordinal_position) AS columns,
               COALESCE(MAX(s.n_live_tup), 0) AS approx_rows
        FROM information_schema.columns c
        LEFT JOIN pg_stat_user_tables s ON s.schemaname = c.table_schema AND s.relname = c.table_name
        WHERE c.table_schema NOT IN ('pg_catalog', 'information_schema', 'console')
        GROUP BY c.table_schema, c.table_name ORDER BY 1, 2""")
    owners = {t["name"]: t.get("owner_role") for t in (config.load_spec().get("db") or {}).get("tables", [])}
    for r in rows:
        r["owner_role"] = owners.get(r["table"])
    return rows


def _ident(name: str) -> str:
    if not IDENT_RE.match(name or ""):
        raise ValueError("이름은 영문, 숫자, _만 쓸 수 있어요")
    return name


def rows(schema: str, table: str, limit: int = 100) -> dict:
    stmt = psql.SQL("SELECT * FROM {}.{} LIMIT %s").format(psql.Identifier(_ident(schema)), psql.Identifier(_ident(table)))
    with store.connect() as c:
        cur = c.execute(stmt, (min(limit, 500),))
        return {"columns": [d.name for d in cur.description], "rows": cur.fetchall()}


def run_sql(text: str) -> dict:
    t = text.strip().rstrip(";")
    if ";" in t or not READ_SQL_RE.match(t) or FORBID_SQL_RE.search(re.sub(r"'[^']*'", "''", t)):
        raise ValueError("여기서는 읽기(SELECT, WITH)만 할 수 있어요. 한 번에 한 문장만요")
    t0 = time.perf_counter()
    with store.connect(autocommit=False) as c:
        c.execute("SET TRANSACTION READ ONLY")
        c.execute("SET LOCAL statement_timeout = '5s'")
        cur = c.execute(t)
        data = cur.fetchmany(500)
        cols = [d.name for d in cur.description] if cur.description else []
        c.rollback()
    return {"columns": cols, "rows": data, "ms": int((time.perf_counter() - t0) * 1000), "truncated": len(data) == 500}


def quality(schema: str, table: str) -> dict:
    s, t = psql.Identifier(_ident(schema)), psql.Identifier(_ident(table))
    with store.connect() as c:
        total = c.execute(psql.SQL("SELECT COUNT(*) AS n FROM {}.{}").format(s, t)).fetchone()["n"]
        sample = total > 1_000_000
        src = psql.SQL("{}.{} TABLESAMPLE SYSTEM (1)").format(s, t) if sample else psql.SQL("{}.{}").format(s, t)
        cols = c.execute("SELECT column_name, data_type FROM information_schema.columns WHERE table_schema=%s AND table_name=%s "
                         "ORDER BY ordinal_position", (schema, table)).fetchall()
        out = []
        for col in cols:
            ci = psql.Identifier(col["column_name"])
            minmax = col["data_type"] not in ("json", "jsonb", "boolean", "ARRAY", "USER-DEFINED", "bytea")
            q = psql.SQL("SELECT COUNT(*) AS n, COUNT({c}) AS filled, COUNT(DISTINCT {c}::text) AS distinct_n"
                         + (", MIN({c})::text AS min, MAX({c})::text AS max" if minmax else "") + " FROM {src}").format(c=ci, src=src)
            r = c.execute(q).fetchone()
            n = r["n"] or 0
            out.append({"column": col["column_name"], "type": col["data_type"], "null_pct": round(100 * (n - r["filled"]) / n, 1) if n else 0,
                        "distinct": r["distinct_n"], "min": r.get("min"), "max": r.get("max")})
    return {"total": total, "sample": sample, "columns": out}


# ------------------------------------------------------------------ 디자인 토큰
VAR_RE = re.compile(r"(--[\w-]+)\s*:\s*([^;]+);(?:\s*/\*\s*(.*?)\s*\*/)?")


def tokens_path() -> str:
    return (config.load_spec().get("design") or {}).get("tokens_file", "")


def tokens_read() -> dict:
    rel = tokens_path()
    if not rel:
        return {"file": "", "tokens": []}
    p = config.safe_path(rel)
    if not os.path.exists(p):
        return {"file": rel, "tokens": [], "missing": True}
    text = open(p, encoding="utf-8").read()
    if rel.endswith(".json"):
        data = json.loads(text or "{}")
        flat = []
        for group, vals in data.items():
            if isinstance(vals, dict):
                flat += [{"name": f"{group}.{k}", "value": str(v), "note": ""} for k, v in vals.items()]
            else:
                flat.append({"name": group, "value": str(vals), "note": ""})
        return {"file": rel, "tokens": flat}
    return {"file": rel, "tokens": [{"name": m.group(1), "value": m.group(2).strip(), "note": m.group(3) or ""}
                                    for m in VAR_RE.finditer(text)]}


def tokens_save(values: dict[str, str]) -> dict:
    rel = tokens_path()
    p = config.safe_path(rel)
    text = open(p, encoding="utf-8").read() if os.path.exists(p) else ""
    for v in values.values():
        if any(ch in str(v) for ch in ";{}<>"):
            raise ValueError("값에 ; { } < > 는 쓸 수 없어요")
    if rel.endswith(".json"):
        data = json.loads(text or "{}")
        for name, val in values.items():
            group, _, key = name.partition(".")
            if key:
                data.setdefault(group, {})[key] = val
            else:
                data[group] = val
        text = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    else:
        for name, val in values.items():
            rx = re.compile(r"(" + re.escape(name) + r"\s*:\s*)([^;]+)(;)")
            if rx.search(text):
                text = rx.sub(lambda m: m.group(1) + val + m.group(3), text, count=1)
            else:
                text = text.replace(":root {", f":root {{\n  {name}: {val};", 1) if ":root {" in text else f":root {{\n  {name}: {val};\n}}\n" + text
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "w", encoding="utf-8") as f:
        f.write(text)
    return tokens_read()


# ------------------------------------------------------------------ 프롬프트
PH_RE = re.compile(r"\{(\w+)\}")


def prompt_dir() -> str:
    return (config.load_spec().get("ai") or {}).get("prompt_dir", "ai/prompts")


def prompts() -> list[dict]:
    d = config.safe_path(prompt_dir())
    out = []
    if os.path.isdir(d):
        for name in sorted(os.listdir(d)):
            if name.endswith((".md", ".txt")):
                text = open(os.path.join(d, name), encoding="utf-8").read()
                out.append({"name": name, "text": text, "placeholders": sorted(set(PH_RE.findall(text)))})
    return out


def prompt_save(name: str, text: str) -> None:
    if not re.match(r"^[\w\-]{1,40}\.(md|txt)$", name):
        raise ValueError("파일 이름은 영문·숫자·-·_ 와 .md 로 해 주세요 (예: system.md)")
    d = config.safe_path(prompt_dir())
    os.makedirs(d, exist_ok=True)
    with open(os.path.join(d, name), "w", encoding="utf-8") as f:
        f.write(text)


# ------------------------------------------------------------------ AI 시험 · 평가
def ai_api() -> dict | None:
    spec = config.load_spec()
    api_id = (spec.get("ai") or {}).get("endpoint")
    return next((a for a in spec.get("api", []) if a["id"] == api_id), None)


def _answer_text(js, api: dict) -> str:
    field = (config.load_spec().get("ai") or {}).get("answer_field") or "reply"
    cur = js
    for part in field.split("."):
        if isinstance(cur, dict) and part in cur:
            cur = cur[part]
        else:
            return json.dumps(js, ensure_ascii=False)[:4000] if js is not None else ""
    return cur if isinstance(cur, str) else json.dumps(cur, ensure_ascii=False)


def ai_try(message: str, extra: dict | None, member: str | None, kind: str = "try") -> dict:
    api = ai_api()
    if not api:
        raise ValueError("project.json ai.endpoint에 AI를 부르는 API 계약 id를 적어 주세요")
    field = (config.load_spec().get("ai") or {}).get("input_field") or "message"
    body = {**(api.get("body") or {}), **(extra or {}), field: message}
    r = apitest.run(api["id"], None, body)
    answer = _answer_text(r.get("json"), api) if r.get("ok") else (r.get("error") or r.get("text", "")[:500])
    try:
        store.add_ai_run(member, kind, message, answer, r.get("ok"), r.get("ms"), r.get("mock", False))
    except Exception:
        pass  # 기록은 DB가 있을 때만
    return {"ok": r.get("ok"), "status": r.get("status"), "ms": r.get("ms"), "mock": r.get("mock"),
            "answer": answer, "raw": r.get("json"), "error": r.get("error")}


def eval_path() -> str:
    return (config.load_spec().get("ai") or {}).get("eval_file", "ai/evals.json")


def evals_read() -> list[dict]:
    p = config.safe_path(eval_path())
    if not os.path.exists(p):
        return []
    with open(p, encoding="utf-8") as f:
        return json.load(f)


def evals_save(cases: list[dict]) -> None:
    p = config.safe_path(eval_path())
    os.makedirs(os.path.dirname(p), exist_ok=True)
    clean = [{"q": c.get("q", ""), "expect_any": [x for x in c.get("expect_any", []) if x],
              "forbid": [x for x in c.get("forbid", []) if x], "note": c.get("note", "")} for c in cases if c.get("q")]
    with open(p, "w", encoding="utf-8") as f:
        json.dump(clean, f, ensure_ascii=False, indent=2)
        f.write("\n")


def evals_run(member: str | None) -> dict:
    results = []
    for c in evals_read():
        r = ai_try(c["q"], None, member, kind="eval")
        a = r["answer"] or ""
        hit = not c.get("expect_any") or any(x in a for x in c["expect_any"])
        bad = [x for x in c.get("forbid", []) if x in a]
        ok = bool(r["ok"]) and hit and not bad
        why = "통과" if ok else ("호출 실패" if not r["ok"] else ("기대한 말 없음" if not hit else f"금지어: {', '.join(bad)}"))
        results.append({**c, "ok": ok, "why": why, "answer": a[:600], "ms": r["ms"], "mock": r["mock"]})
    passed = sum(1 for r in results if r["ok"])
    summary = {"at": time.strftime("%m-%d %H:%M"), "passed": passed, "total": len(results),
               "avg_ms": int(sum(r["ms"] or 0 for r in results) / len(results)) if results else 0,
               "mock": any(r["mock"] for r in results)}
    try:
        hist = store.kv_get("ai.eval_history", []) or []
        store.kv_set("ai.eval_history", ([summary] + hist)[:20], member)
    except Exception:
        pass
    return {"results": results, "summary": summary}


# ------------------------------------------------------------------ 문서
def doc(rel: str) -> dict:
    p = config.safe_path(rel)
    if not rel.endswith(".md") or not os.path.isfile(p):
        raise FileNotFoundError(rel)
    return {"path": rel, "text": open(p, encoding="utf-8").read()}


def docs_list() -> list[str]:
    d = config.safe_path("docs")
    out = []
    for base, _, files in os.walk(d):
        for f in files:
            if f.endswith(".md"):
                out.append(os.path.relpath(os.path.join(base, f), config.ROOT).replace(os.sep, "/"))
    return sorted(out)
