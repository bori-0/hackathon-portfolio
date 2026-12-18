"""
완성 체크리스트 엔진.

항목은 project.json "checklist"(스킬이 기획안에서 만든 것) + 화면에서 추가한 항목(console.items_extra).
항목마다 "무엇이 있으면 끝났는지"를 코드로 확인하고, 사람이 확인해야 하는 것은 manual로 둔다.

확인 종류 (check: 글자 하나 또는 목록)
  file:<경로>              저장소에 그 파일이 있다
  text:<경로>|<글자>        그 파일에 그 글자가 있다
  env:<이름>               .env에 그 값이 채워져 있다
  route:<METHOD> <경로>    서비스 백엔드에 그 API 경로가 있다 (/openapi.json)
  api:<계약 id>            그 API를 불렀을 때 응답이 계약 모양과 맞는다 (mock이어도 됨)
  real:<계약 id>           계약과 맞고, 가짜(mock) 데이터가 아니다
  table:<표 이름>          DB에 그 표가 있다
  url:<frontend|app|service>  그 주소가 열린다
  branch:<접두어>          GitHub에 그 이름으로 시작하는 브랜치가 있다
  pr:<글자>                그 글자가 들어간 PR이 병합됐다
  edited:<경로>            스캐폴드가 만든 뒤 사람이 고쳤다 (첫 커밋 뒤 기록이 있거나, 아직 기록 안 한 변경이 있다)
  evals:<개수>             AI 평가 세트가 그 개수 이상이고, 마지막 실행이 mock 아닌 답으로 80% 넘게 통과
  feedback:<최대 개수>      아직 처리 안 된 화면 피드백(핀)이 그 개수 이하
  lint:tokens              화면 코드에 디자인 토큰 밖 색(#hex)이 없다
  components:<최대>         아직 코드로 안 만든 컴포넌트가 그 개수 이하
  spec:requirements        요구사항이 있고 Must가 1개 이상
  spec:features            Must 요구사항이 모두 기능에 연결됨
  spec:ia                  Must 기능이 모두 IA 화면에 들어감
  spec:flow                핵심 플로우(화면 순서)가 있음
  manual                   사람이 확인

상태: done(끝) / partial(일부) / todo(아직) / manual(사람 확인 대기) / skip(건너뜀: 이 프로젝트에선 생략, 이유 필수)
사람이 고른 상태(console.item_state.manual)가 있으면 그것이 우선이다.
"""
from __future__ import annotations

import os
import threading
import time

from . import apitest, config, gitops, store

STAGES = ["초기 세팅", "준비", "첫 연결", "완성", "발표"]
_CTX: dict = {"at": 0.0, "data": None}
_API_CACHE: dict = {}
_lock = threading.Lock()


def rules_preamble() -> str:
    spec = config.load_spec()
    lines = ["이 저장소의 CLAUDE.md 팀 규칙을 먼저 읽고 지켜 줘. 특히:",
             "- main에 직접 올리지 말고 기능 브랜치(feat/… 등)에서 작업",
             "- 키·토큰·DB 주소는 .env에만. 코드·문서·커밋에 쓰지 않기",
             "- project.json의 api(연결 약속) 모양을 바꿔야 하면 바꾸기 전에 나에게 먼저 말하기",
             "- 다른 사람 담당 파일은 통째로 바꾸지 않기",
             "- 만든 코드는 내가 발표에서 설명할 수 있게 짧게 설명해 주기"]
    for r in spec.get("rules", [])[:6]:
        lines.append(f"- {r}")
    return "\n".join(lines) + "\n\n"


FRESH = 15     # 이보다 오래되면 뒤에서 새로 모은다 (화면에는 일단 있던 값을 바로 준다)
STALE_MAX = 180   # 이보다 오래된 값은 쓰지 않고 기다려서 새로 모은다
_SETUP_KINDS = ("db", "git", "vscode", "team")


def _build_context() -> dict:
    """확인에 쓸 정보 모으기 — DB·git·GitHub·서비스를 부르므로 느릴 수 있다."""
    ctx: dict = {"env": config.read_env(), "tables": None, "routes": apitest.openapi_paths(),
                 "branches": None, "prs": None, "setup": {}}
    try:
        rows = store.q("SELECT table_schema, table_name FROM information_schema.tables "
                       "WHERE table_schema NOT IN ('pg_catalog','information_schema','console')")
        ctx["tables"] = {r["table_name"] for r in rows} | {f'{r["table_schema"]}.{r["table_name"]}' for r in rows}
    except Exception:
        ctx["tables"] = None
    try:
        out = gitops.run(["branch", "-r", "--format=%(refname:short)"], [], check=False)
        ctx["branches"] = {b.split("/", 1)[1] for b in out.splitlines() if "/" in b}
    except Exception:
        ctx["branches"] = None
    ctx["prs"] = gitops.prs()
    # 초기 세팅 자동 확인(DB 접속·GitHub main·main 보호 등)도 여기서 미리 해 둔다 → 체크리스트 요청이 기다리지 않음
    from . import setup
    keys = set()
    for it in config.load_spec().get("checklist", []):
        cs = list(_as_list(it.get("check")))
        for opt in ((it.get("choice") or {}).get("options") or []):
            cs += list(_as_list(opt.get("check")))
        for st in it.get("todo", []):
            if isinstance(st, dict) and st.get("check"):
                cs += list(_as_list(st["check"]))
        keys |= {c for c in cs if c.partition(":")[0] in _SETUP_KINDS}
    for key in sorted(keys):
        kind, _, arg = key.partition(":")
        ctx["setup"][key] = setup.probe(kind, arg.strip())
    return ctx


_refreshing = threading.Event()


def _refresh_bg() -> None:
    try:
        ctx = _build_context()
        with _lock:
            _CTX.update(at=time.time(), data=ctx)
    finally:
        _refreshing.clear()


def _context() -> dict:
    """확인에 쓸 정보 (FRESH초 안이면 그대로, 오래됐으면 있던 값을 주고 뒤에서 새로 모음)."""
    with _lock:
        data, age = _CTX["data"], time.time() - _CTX["at"]
    if data is not None and age < FRESH:
        return data
    if data is not None and age < STALE_MAX:
        if not _refreshing.is_set():
            _refreshing.set()
            threading.Thread(target=_refresh_bg, name="checks-refresh", daemon=True).start()
        return data
    ctx = _build_context()
    with _lock:
        _CTX.update(at=time.time(), data=ctx)
    return ctx


API_TTL = 45          # 보통 API는 45초마다 다시 불러 확인
AI_API_TTL = 30 * 60  # AI를 부르는 API는 진짜 답을 받았으면 30분 동안 다시 부르지 않는다 (무료 한도 아끼기)


def _ai_api_ids() -> set:
    """AI를 부르는 API: project.json ai.endpoint + 역할이 ai인 계약."""
    spec = config.load_spec()
    ids = {a.get("id") for a in spec.get("api", []) if a.get("role") == "ai"}
    ids.add((spec.get("ai") or {}).get("endpoint"))
    return {i for i in ids if i}


def _ttl(api_id: str, r: dict | None) -> int:
    # mock·오류 답은 AI 비용이 들지 않으니 짧게 → 키를 넣으면 바로 '진짜'로 바뀐다
    real = bool(r) and r.get("ok") and not r.get("mock")
    return AI_API_TTL if real and api_id in _ai_api_ids() else API_TTL


def _api_result(api_id: str) -> dict | None:
    hit = _API_CACHE.get(api_id)
    if hit and time.time() - hit[0] < _ttl(api_id, hit[1]):
        return hit[1]
    try:
        r = apitest.run(api_id, None, None)
    except KeyError:
        r = None
    _API_CACHE[api_id] = (time.time(), r)
    return r


def _url_ok(name: str, ctx: dict) -> bool:
    cache = ctx.setdefault("urls", {})
    if name not in cache:
        u = config.url(name)
        cache[name] = bool(u) and apitest.http("GET", u, timeout=3)["status"] > 0
    return cache[name]


def evaluate(check: str, ctx: dict) -> tuple[bool | None, str]:
    """(통과 여부, 설명). 알 수 없으면 None."""
    kind, _, arg = check.partition(":")
    arg = arg.strip()
    if kind == "manual":
        return None, "사람 확인"
    if kind == "file":
        return os.path.exists(config.safe_path(arg)), f"파일 {arg}"
    if kind == "text":
        path, _, needle = arg.partition("|")
        p = config.safe_path(path)
        if not os.path.isfile(p):
            return False, f"{path} 없음"
        with open(p, encoding="utf-8", errors="ignore") as f:
            return needle in f.read(), f"{path}에 '{needle}'"
    if kind == "env":
        return bool(ctx["env"].get(arg)), f".env {arg}"
    if kind == "route":
        if ctx["routes"] is None:
            return None, "서비스 백엔드가 꺼져 있어 확인 못 함"
        m, _, p = arg.partition(" ")
        return (m.upper(), p) in ctx["routes"], f"API {arg}"
    if kind in ("api", "real"):
        r = _api_result(arg)
        if r is None:
            return False, f"계약 {arg} 없음"
        if r.get("status") == 0:
            return None, "서비스 백엔드가 꺼져 있어 확인 못 함"
        ok = bool(r.get("contract_ok")) and (kind == "api" or not r.get("mock"))
        why = "계약 모양 맞음" if r.get("contract_ok") else "계약 모양 다름"
        if kind == "real" and r.get("mock"):
            why = "아직 가짜(mock) 데이터"
        return ok, f"{arg}: {why}"
    if kind == "table":
        if ctx["tables"] is None:
            return None, "DB 접속 안 됨"
        return arg in ctx["tables"], f"표 {arg}"
    if kind == "url":
        if not config.url(arg):
            return False, f"{arg} 주소 없음 (project.json urls)"
        return _url_ok(arg, ctx), f"{arg} 주소"
    if kind == "snapshot":
        from . import live
        try:
            d = live.snapshot_diff()
        except Exception:
            return None, "공유 DB·git 확인 불가"
        if not d["enabled"]:
            return None, "공유 DB 없음 (혼자 모드)"
        n = len(d["differs"]) + len(d["missing"])
        return n == 0, (f"main이 최신 공유본과 같음" if n == 0 else f"main과 다른 공유 파일 {n}개")
    if kind == "branch":
        if ctx["branches"] is None:
            return None, "git 원격 없음"
        return any(b.startswith(arg) for b in ctx["branches"]), f"브랜치 {arg}*"
    if kind == "pr":
        if ctx["prs"] is None:
            return None, "gh 로그인 필요"
        return any(p.get("mergedAt") and (arg in p.get("headRefName", "") or arg in p.get("title", ""))
                   for p in ctx["prs"]), f"PR '{arg}' 병합"
    if kind == "feedback":
        from . import files
        n = len(files.feedback("open"))
        return n <= int(arg or 0), f"열린 피드백 {n}개"
    if kind == "lint" and arg == "tokens":
        from . import files
        n = files.token_lint()["count"]
        return n == 0, f"토큰 밖 색 {n}곳"
    if kind == "components":
        from . import files
        n = files.component_unmade()
        return n <= int(arg or 0), f"안 만든 컴포넌트 {n}개"
    if kind == "spec":
        from . import spec as sp
        c = sp.check()
        if arg == "requirements":
            return c["req_count"] > 0 and c["must_count"] > 0, f"요구사항 {c['req_count']}개 · Must {c['must_count']}개"
        if arg == "features":
            return c["feature_count"] > 0 and not c["must_without_feature"], (
                f"기능 {c['feature_count']}개" + (f" · 기능 없는 Must: {', '.join(c['must_without_feature'])}" if c["must_without_feature"] else ""))
        if arg == "ia":
            return c["screen_count"] > 0 and not c["must_features_without_screen"], (
                f"화면 {c['screen_count']}개" + (f" · 화면 없는 Must 기능: {', '.join(c['must_features_without_screen'])}" if c["must_features_without_screen"] else ""))
        if arg == "flow":
            return c["flow_ok"], "핵심 플로우 " + ("있음" if c["flow_ok"] else "없음")
    if kind == "edited":
        out = gitops.run(["log", "--format=%h", "--", arg], [], check=False).split()
        dirty = gitops.run(["status", "--porcelain", "--", arg], [], check=False).strip()
        return len(out) > 1 or bool(dirty), f"{arg} 고침"
    if kind == "evals":
        try:
            from . import tools
            n = len(tools.evals_read())
            hist = store.kv_get("ai.eval_history", []) or []
        except Exception:
            return None, "확인 못 함"
        last = hist[0] if hist else None
        ok = n >= int(arg or 0) and bool(last) and not last.get("mock") and last["total"] and last["passed"] / last["total"] >= 0.8
        return ok, f"평가 {n}개" + (f", 마지막 {last['passed']}/{last['total']}" + (" (mock)" if last.get("mock") else "") if last else ", 아직 안 돌림")
    if kind == "choice":
        it = next((c for c in config.load_spec().get("checklist", []) if c.get("id") == arg), None)
        ch = (it or {}).get("choice") or {}
        if ch.get("selected"):
            return True, f"{ch['label']}: {_opt_label(ch, ch['selected'])} (확정)"
        if ch.get("default"):
            return False, f"기본값 {_opt_label(ch, ch['default'])} — 맞으면 '이대로 확정'"
        return False, f"{ch.get('label', '선택')} 선택 필요"
    if kind in ("db", "git", "vscode", "team"):
        from . import setup
        key = f"{kind}:{arg}"
        cache = ctx.setdefault("setup", {})
        if key not in cache:
            cache[key] = setup.probe(kind, arg)
        return cache[key]
    return None, f"모르는 확인 종류: {kind}"


def _opt_label(ch: dict, oid: str) -> str:
    return next((o["label"] for o in ch.get("options", []) if o["id"] == oid), oid)


def resolve_choice(it: dict) -> dict:
    """드롭다운 항목: 고른 선택지(없으면 기획안 기본값)의 설명·순서·확인·명령·버튼으로 바꾼다."""
    ch = it.get("choice")
    if not ch:
        return it
    sel = ch.get("selected") or ch.get("default")
    opt = next((o for o in ch.get("options", []) if o["id"] == sel), None)
    out = dict(it)
    if opt:
        for k in ("explain", "todo", "check", "prompt", "actions"):
            if k in opt:
                out[k] = opt[k]
    if not sel:
        out["check"] = [f"choice:{it['id']}"]
        out["explain"] = (it.get("explain") or "") + (" " if it.get("explain") else "") + "기획안에서 정하지 못했어요. 아래에서 골라 주세요."
    out["choice"] = {"label": ch["label"], "selected": ch.get("selected"), "default": ch.get("default"), "why": ch.get("why", ""),
                     "affects": ch.get("affects"), "current": sel,
                     "options": [{"id": o["id"], "label": o["label"], "explain": o.get("explain", "")} for o in ch.get("options", [])]}
    return out


def _as_list(c) -> list[str]:
    if not c:
        return ["manual"]
    return [c] if isinstance(c, str) else list(c)


def items() -> list[dict]:
    spec = config.load_spec()
    out = [dict(it, source="spec") for it in spec.get("checklist", [])]
    try:
        for e in store.extra_items():
            out.append({"id": e["item_id"], "role": e["role"], "stage": e["stage"], "title": e["title"],
                        "explain": e["detail"], "check": "manual", "source": "added", "created_by": e["created_by"]})
    except Exception:
        pass
    return out


def checklist() -> dict:
    ctx = _context()
    try:
        states = store.item_states()
        db_ok = True
    except Exception:
        states, db_ok = {}, False
    pre = rules_preamble()
    result = []
    for it in map(resolve_choice, items()):
        checks = []
        for c in _as_list(it.get("check")):
            ok, why = evaluate(c, ctx)
            checks.append({"check": c, "ok": ok, "why": why})
        st = states.get(it["id"], {})
        auto = [c for c in checks if c["check"] != "manual"]
        if auto and all(c["ok"] for c in auto):
            status = "done"
        elif any(c["ok"] for c in auto):
            status = "partial"
        elif not auto:
            status = "manual"
        else:
            status = "todo"
        steps = []
        for i, s in enumerate(it.get("todo", [])):
            text, scheck = (s, None) if isinstance(s, str) else (s.get("text", ""), s.get("check"))
            sok = evaluate(scheck, ctx)[0] if scheck else None
            if sok is None:
                sok = bool((st.get("steps") or {}).get(str(i)))
            steps.append({"text": text, "done": sok, "auto": bool(scheck)})
        if st.get("manual"):
            status = st["manual"]   # done / partial / todo / skip
        elif status in ("todo", "manual") and steps and any(s["done"] for s in steps):
            status = "partial"
        prs = []
        if ctx["prs"]:
            keys = [k for k in [it.get("branch"), it["id"]] if k]
            prs = [{"number": p["number"], "state": "병합됨" if p.get("mergedAt") else ("열림" if p["state"] == "OPEN" else "닫힘"),
                    "url": p["url"], "checks": p.get("checks")} for p in ctx["prs"] if any(k in p.get("headRefName", "") for k in keys)
                   and (p.get("mergedAt") or p["state"] == "OPEN")][:3]
        prompt = it.get("prompt") or ""
        if not prompt and it.get("todo"):
            prompt = f"'{it['title']}'를 하려고 해. 아래 순서로 같이 해 줘.\n" + "\n".join(
                f"{i + 1}. {s['text']}" for i, s in enumerate(steps))
        result.append({**it, "checks": checks, "steps": steps, "status": status, "prs": prs,
                       "owner": st.get("owner") or ((config.load_spec().get("lead") or it.get("owner_default")) if it.get("stage") == "초기 세팅" else None),
                       "note": st.get("note", ""), "manual": st.get("manual"),
                       "skip_reason": st.get("skip_reason", ""),
                       "updated_by": st.get("updated_by"),
                       "ai_prompt": (pre + prompt) if prompt else ""})
    roles = config.load_spec().get("roles", [])
    return {"items": result, "stages": STAGES, "roles": roles, "db_ok": db_ok,
            "service_up": ctx["routes"] is not None, "gh": ctx["prs"] is not None,
            "summary": summarize(result, roles)}


def summarize(items_: list[dict], roles: list[dict]) -> dict:
    skipped = len([i for i in items_ if i["status"] == "skip"])
    items_ = [i for i in items_ if i["status"] != "skip"]   # 건너뛴 항목은 진행률 계산에서 뺀다

    def pct(lst):
        if not lst:
            return 0
        score = sum(1 if i["status"] == "done" else 0.5 if i["status"] == "partial" else 0 for i in lst)
        return round(100 * score / len(lst))
    by_role = [{"id": r["id"], "label": r["label"], "total": len([i for i in items_ if i["role"] == r["id"]]),
                "done": len([i for i in items_ if i["role"] == r["id"] and i["status"] == "done"]),
                "pct": pct([i for i in items_ if i["role"] == r["id"]])} for r in roles]
    by_stage = [{"stage": s, "pct": pct([i for i in items_ if i.get("stage") == s]),
                 "total": len([i for i in items_ if i.get("stage") == s])} for s in STAGES]
    return {"pct": pct(items_), "total": len(items_), "done": len([i for i in items_ if i["status"] == "done"]),
            "skipped": skipped, "by_role": by_role, "by_stage": by_stage}


def invalidate(all_apis: bool = False) -> None:
    """체크리스트를 다시 모으게 한다. AI API 결과는 all_apis=True('새로 확인' 버튼)일 때만 지운다
    (깃·선택·파일 저장 등 편집툴 곳곳에서 불려서, 매번 지우면 AI를 계속 다시 부르게 됨)."""
    with _lock:
        _CTX["data"] = None
    keep = set() if all_apis else _ai_api_ids()
    for k in [k for k in _API_CACHE if k not in keep]:
        _API_CACHE.pop(k, None)
