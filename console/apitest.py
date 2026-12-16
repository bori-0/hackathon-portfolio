"""
API 시험대 · 계약 검사.

계약(연결 약속) = project.json의 "api" 목록. 화면과 백엔드가 이 모양으로 주고받기로 한 약속이다.
- 편집툴 서버가 서비스 백엔드를 대신 불러서(프록시) 상태 코드·걸린 시간·mock 여부·응답을 보여 준다.
  (팀원 브라우저가 서비스 주소에 직접 닿지 않아도 된다.)
- 받은 JSON을 칸마다 계약과 비교한다: ✔ 맞음 / ✘ 없음·자료형 다름.
- 서비스가 FastAPI라면 /openapi.json으로 "만들어진 경로"를 알아낸다.
- 응답 머리글 X-Mock: 1 이면 아직 가짜 데이터(스텁)를 돌려주는 중이다.

칸 경로 예: reply, items[], items[].name, meta.total
자료형: str, int, number, bool, date(YYYY-MM-DD), datetime, list, list[str], list[number], dict, any
"""
from __future__ import annotations

import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request

from . import config

DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
DATETIME_RE = re.compile(r"^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}")


def http(method: str, url: str, body=None, timeout: float = 30.0, headers: dict | None = None) -> dict:
    """서버 쪽에서 HTTP 호출. 실패해도 예외 대신 결과 dict."""
    data = None
    h = {"Accept": "application/json", **(headers or {})}
    if body is not None:
        data = json.dumps(body).encode("utf-8")
        h["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, method=method.upper(), headers=h)
    t0 = time.perf_counter()
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            raw = r.read()
            status, hdrs = r.status, dict(r.headers)
    except urllib.error.HTTPError as e:
        raw, status, hdrs = e.read(), e.code, dict(e.headers or {})
    except Exception as e:  # 연결 안 됨, 시간 초과 등
        return {"ok": False, "status": 0, "ms": int((time.perf_counter() - t0) * 1000),
                "error": f"{type(e).__name__}: {e}", "json": None, "text": "", "mock": False}
    ms = int((time.perf_counter() - t0) * 1000)
    text = raw.decode("utf-8", errors="replace")
    try:
        js = json.loads(text) if text else None
    except ValueError:
        js = None
    mock = str(hdrs.get("X-Mock") or hdrs.get("x-mock") or "") == "1"
    return {"ok": 200 <= status < 300, "status": status, "ms": ms, "json": js,
            "text": text[:20000], "mock": mock, "error": None}


def build_url(base: str, path: str, query: dict | None) -> str:
    path_params = re.findall(r"\{(\w+)\}", path)
    query = dict(query or {})
    for p in path_params:
        path = path.replace("{" + p + "}", urllib.parse.quote(str(query.pop(p, ""))))
    qs = urllib.parse.urlencode({k: v for k, v in query.items() if v not in (None, "")})
    return base.rstrip("/") + path + (("?" + qs) if qs else "")


def _type_ok(val, typ: str) -> bool:
    if typ == "any":
        return True
    if typ == "str":
        return isinstance(val, str)
    if typ == "int":
        return isinstance(val, int) and not isinstance(val, bool)
    if typ == "number":
        return isinstance(val, (int, float)) and not isinstance(val, bool)
    if typ == "bool":
        return isinstance(val, bool)
    if typ == "date":
        return isinstance(val, str) and bool(DATE_RE.match(val))
    if typ == "datetime":
        return isinstance(val, str) and bool(DATETIME_RE.match(val))
    if typ == "dict":
        return isinstance(val, dict)
    if typ == "list":
        return isinstance(val, list)
    m = re.match(r"^list\[(\w+)\]$", typ)
    if m:
        return isinstance(val, list) and all(_type_ok(v, m.group(1)) for v in val)
    return True


def _get(obj, path: str):
    """'items[].name' → 모든 항목의 name 목록. 없으면 KeyError."""
    parts = path.split(".")
    cur = [obj]
    for p in parts:
        many = p.endswith("[]")
        key = p[:-2] if many else p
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


def check(spec: dict, js) -> list[dict]:
    """계약 칸마다 결과."""
    out = []
    for f in spec.get("fields", []):
        path, typ, required, desc = (list(f) + [None, None, None, None])[:4]
        typ = typ or "any"
        try:
            vals = _get(js, path) if path else [js]
        except (KeyError, TypeError):
            out.append({"path": path, "type": typ, "required": bool(required), "desc": desc,
                        "ok": not required, "msg": "없음" + ("" if required else " (선택 칸)")})
            continue
        bad = [v for v in vals if v is not None and not _type_ok(v, typ)]
        nulls = [v for v in vals if v is None]
        ok = not bad and not (required and nulls)
        msg = "맞음" if ok else (f"자료형 다름: {type(bad[0]).__name__}" if bad else "빈 값(null)")
        out.append({"path": path, "type": typ, "required": bool(required), "desc": desc, "ok": ok, "msg": msg,
                    "sample": vals[0] if vals else None})
    return out


def openapi_paths() -> dict | None:
    """서비스의 /openapi.json → {(METHOD, path)} 집합. FastAPI가 아니거나 꺼져 있으면 None."""
    base = config.url("service")
    if not base:
        return None
    r = http("GET", base.rstrip("/") + "/openapi.json", timeout=4)
    if not r["ok"] or not isinstance(r["json"], dict):
        return None
    out = set()
    for p, ops in (r["json"].get("paths") or {}).items():
        for m in ops:
            out.add((m.upper(), p))
    return out


def run(api_id: str, query: dict | None, body) -> dict:
    spec = next((a for a in config.load_spec().get("api", []) if a["id"] == api_id), None)
    if not spec:
        raise KeyError(api_id)
    base = config.url("service")
    if not base:
        return {"ok": False, "error": "project.json urls.service(또는 .env SERVICE_URL)가 비어 있어요"}
    q = spec.get("query", {}) if query is None else query
    b = spec.get("body") if body is None else body
    url = build_url(base, spec["path"], q)
    method = spec.get("method", "GET")
    r = http(method, url, body=b if method.upper() in ("POST", "PUT", "PATCH") else None)
    r["url"] = url.replace(base.rstrip("/"), "{service}")
    r["fields"] = check(spec, r["json"]) if r["ok"] and r["json"] is not None else []
    r["contract_ok"] = r["ok"] and all(f["ok"] for f in r["fields"])
    return r


def contract_status() -> list[dict]:
    """계약 목록 + 서비스에 경로가 있는지 (openapi 기준)."""
    paths = openapi_paths()
    out = []
    for a in config.load_spec().get("api", []):
        exists = None if paths is None else (a.get("method", "GET").upper(), a["path"]) in paths
        out.append({**a, "exists": exists})
    return out
