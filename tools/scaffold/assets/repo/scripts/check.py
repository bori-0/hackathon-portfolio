#!/usr/bin/env python3
"""
자동 검사 — PR마다 GitHub Actions가 돌리고, AI에게도 "이게 통과할 때까지 고쳐"라고 시킨다.

    python scripts/check.py            # 비밀값 + 연결 약속(API 모양) 검사. mock은 경고만
    python scripts/check.py --strict   # mock이 남아 있어도 실패 (발표 전 마지막 확인용)

검사
  1. 비밀값: Git에 올라갈 파일에 DB 비밀번호가 든 주소, 토큰 모양, 키 대입이 없는지
  2. 연결 약속: project.json api마다 서비스 백엔드를 실제로 불러서 응답 모양(칸·자료형)이 약속과 같은지
     (서버를 켜지 않고 FastAPI TestClient로 부른다. DB가 필요한 API는 DATABASE_URL이 있어야 통과)
결과는 표로 출력하고, GitHub Actions에서는 PR 요약(Summary)에도 쓴다.
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
STRICT = "--strict" in sys.argv

SECRET_RES = [
    (re.compile(r"postgres(?:ql)?://[^\s:/@]+:[^\s@{}<]+@"), "DB 접속 주소(비밀번호 포함)"),
    (re.compile(r"\b(?:ghp_|github_pat_|sk-ant-|sk-)[A-Za-z0-9_\-]{20,}"), "토큰처럼 보이는 값"),
    (re.compile(r"(?i)\b(?:API_KEY|AI_API_KEY|PASSWORD|SECRET|TOKEN|CONSOLE_PIN)\s*=\s*['\"]?[^\s'\"#{}]{6,}"), "비밀값 대입"),
]
SKIP = (".env.example", "scripts/check.py", ".github/workflows/check.yml", "console/gitops.py", "backend/console/gitops.py")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
DATETIME_RE = re.compile(r"^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}")


def tracked_files() -> list[str]:
    try:
        out = subprocess.run(["git", "ls-files"], cwd=ROOT, capture_output=True, text=True, encoding="utf-8", check=True).stdout
        return [l for l in out.splitlines() if l]
    except Exception:
        files = []
        for base, dirs, names in os.walk(ROOT):
            dirs[:] = [d for d in dirs if d not in (".git", "node_modules", "venv", ".venv", "__pycache__")]
            files += [os.path.relpath(os.path.join(base, n), ROOT).replace(os.sep, "/") for n in names]
        return files


def check_secrets() -> list[str]:
    bad = []
    for rel in tracked_files():
        if rel.endswith(SKIP) or rel == ".env" or rel.startswith(".env.") or rel.startswith("tools/scaffold/"):  # 생성기 사본의 예시 주소는 검사에서 뺀다
            if rel == ".env":
                bad.append(".env 파일이 Git에 올라가 있어요 (git rm --cached .env)")
            continue
        p = os.path.join(ROOT, rel)
        if not os.path.isfile(p) or os.path.getsize(p) > 2_000_000:
            continue
        try:
            text = open(p, encoding="utf-8").read()
        except (UnicodeDecodeError, OSError):
            continue
        for rx, what in SECRET_RES:
            m = rx.search(text)
            if m:
                bad.append(f"{rel}:{text.count(chr(10), 0, m.start()) + 1} {what}")
    return bad


def type_ok(v, t: str) -> bool:
    if t == "any":
        return True
    if t == "str":
        return isinstance(v, str)
    if t == "int":
        return isinstance(v, int) and not isinstance(v, bool)
    if t == "number":
        return isinstance(v, (int, float)) and not isinstance(v, bool)
    if t == "bool":
        return isinstance(v, bool)
    if t == "date":
        return isinstance(v, str) and bool(DATE_RE.match(v))
    if t == "datetime":
        return isinstance(v, str) and bool(DATETIME_RE.match(v))
    if t == "dict":
        return isinstance(v, dict)
    if t == "list":
        return isinstance(v, list)
    m = re.match(r"^list\[(\w+)\]$", t)
    if m:
        return isinstance(v, list) and all(type_ok(x, m.group(1)) for x in v)
    return True


def get_path(obj, path: str):
    cur = [obj]
    for part in path.split("."):
        many = part.endswith("[]")
        key = part[:-2] if many else part
        nxt = []
        for c in cur:
            if not isinstance(c, dict) or key not in c:
                raise KeyError(path)
            v = c[key]
            if many:
                if not isinstance(v, list):
                    raise TypeError(path)
                nxt.extend(v)
            else:
                nxt.append(v)
        cur = nxt
    return cur


def check_contracts() -> tuple[list[dict], str | None]:
    with open(os.path.join(ROOT, "project.json"), encoding="utf-8") as f:
        spec = json.load(f)
    try:
        from fastapi.testclient import TestClient
        from backend.main import app
    except Exception as e:  # httpx 없음, 문법 오류 등
        return [], f"서비스 백엔드를 불러오지 못했어요: {type(e).__name__}: {e}"
    client = TestClient(app, raise_server_exceptions=False)
    rows = []
    for a in spec.get("api", []):
        path = a["path"]
        q = dict(a.get("query") or {})
        for k in re.findall(r"\{(\w+)\}", path):
            path = path.replace("{" + k + "}", urllib.parse.quote(str(q.pop(k, "x"))))
        method = a.get("method", "GET").upper()
        try:
            r = client.request(method, path, params=q or None, json=a.get("body") if method in ("POST", "PUT", "PATCH") else None)
        except Exception as e:
            rows.append({"api": a, "ok": False, "why": f"호출 실패: {e}", "mock": False})
            continue
        mock = r.headers.get("x-mock") == "1"
        if r.status_code >= 400:
            hint = " (경로 없음)" if r.status_code in (404, 405) else ""
            rows.append({"api": a, "ok": False, "why": f"HTTP {r.status_code}{hint}: {r.text[:120]}", "mock": mock})
            continue
        try:
            js = r.json()
        except ValueError:
            rows.append({"api": a, "ok": False, "why": "JSON이 아님", "mock": mock})
            continue
        bad = []
        for fld in a.get("fields", []):
            p, t, req = (list(fld) + [None, "any", False])[:3]
            try:
                vals = get_path(js, p)
            except (KeyError, TypeError):
                if req:
                    bad.append(f"{p} 없음")
                continue
            if any(v is not None and not type_ok(v, t or "any") for v in vals):
                bad.append(f"{p} 자료형≠{t}")
            elif req and any(v is None for v in vals):
                bad.append(f"{p} null")
        ok = not bad and not (STRICT and mock)
        why = ", ".join(bad) if bad else ("mock (가짜 데이터)" if mock else "약속과 맞음")
        rows.append({"api": a, "ok": ok, "why": why, "mock": mock})
    return rows, None


def main() -> int:
    secrets = check_secrets()
    rows, load_err = check_contracts()
    lines = ["## 자동 검사", ""]
    lines.append(f"### 비밀값 {'✔ 없음' if not secrets else f'✘ {len(secrets)}건'}")
    lines += [f"- {s}" for s in secrets]
    lines += ["", "### 연결 약속 (project.json api)"]
    if load_err:
        lines.append(f"✘ {load_err}")
    else:
        lines += ["| | API | 결과 |", "|---|---|---|"]
        for r in rows:
            mark = "✔" if r["ok"] and not r["mock"] else ("⚠" if r["ok"] else "✘")
            lines.append(f"| {mark} | `{r['api'].get('method', 'GET')} {r['api']['path']}` ({r['api']['id']}) | {r['why']} |")
        mocks = [r for r in rows if r["mock"]]
        if mocks and not STRICT:
            lines.append(f"\n⚠ mock {len(mocks)}개 — 발표 전에는 `python scripts/check.py --strict`로 확인")
    report = "\n".join(lines)
    print(report)
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a", encoding="utf-8") as f:
            f.write(report + "\n")
    failed = bool(secrets) or bool(load_err) or any(not r["ok"] for r in rows)
    print("\n결과:", "실패 ✘" if failed else "통과 ✔")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
