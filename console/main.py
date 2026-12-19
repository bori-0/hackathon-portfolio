"""
팀 편집툴 서버. 저장소 루트에서 (팀 서버 컴퓨터 한 대가 켠다):

    uvicorn console.main:app --host 0.0.0.0 --port 8100

- 팀원은 같은 와이파이에서 http://<팀 서버 IP>:8100 으로 연다. 처음 한 번 팀 PIN을 넣는다.
- 팀 서버 컴퓨터에서 http://localhost:8100 으로 열면 PIN 없이 열리고, 깃허브 버튼도 쓸 수 있다.
- 상태(체크·담당·프로필·이력)는 .env의 DATABASE_URL이 가리키는 PostgreSQL console 스키마에 저장된다.

화면: static/ (홈 = 대시보드·체크리스트, 역할 탭은 project.json roles, 깃허브, 설정)
"""
from __future__ import annotations

import base64
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request

import psycopg
from fastapi import Body, Depends, FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles

from . import apitest, checks, claude_run, config, files, gitops, integrate, live, setup, spec, store, tools

VERSION = "1.0.0"
app = FastAPI(title="팀 편집툴", docs_url="/api/_docs", openapi_url="/api/_openapi.json")
PIN = config.ensure_pin()
print(f"\n  팀 편집툴 · 팀원 주소 http://{config.lan_ip()}:{config.CONSOLE_PORT}/console/  · 팀 PIN {PIN}\n", flush=True)
LOCAL_HOSTS = {"127.0.0.1", "::1", "localhost"}


def is_local(request: Request) -> bool:
    return (request.client.host if request.client else "") in LOCAL_HOSTS


def member_of(request: Request) -> str | None:
    m = request.headers.get("X-Member")
    return urllib.parse.unquote(m)[:40] if m else None


def local_only(request: Request):
    if not is_local(request):
        raise HTTPException(403, "깃허브·Claude Code 버튼은 내 노트북에서 연 편집툴(localhost)에서만 써요")


@app.middleware("http")
async def pin_guard(request: Request, call_next):
    p = request.url.path
    if p.startswith("/api/") and p not in ("/api/ping", "/api/auth") and not is_local(request):
        # EventSource는 머리글을 못 보내서 실시간 알림만 ?pin= 으로 받는다
        given = request.headers.get("X-Console-Pin") or (request.query_params.get("pin") if p.startswith("/api/events") else None)
        if given != PIN:
            return JSONResponse({"detail": "팀 PIN이 필요해요"}, status_code=401)
    resp = await call_next(request)
    # 무언가 저장한 직후에는 공유 DB 동기화를 바로 깨운다 (다음 동기화 주기를 기다리지 않게)
    if request.method == "POST" and p.startswith("/api/") and resp.status_code < 400 and not p.startswith("/api/git/"):
        live.kick(member_of(request))
    # 편집툴 화면 파일(app.js 등)은 매번 바뀌었는지 서버에 묻게 한다 (안 바뀌었으면 304라 가볍다).
    # 없으면 브라우저가 예전 app.js를 캐시에서 그대로 써서, 편집툴을 고쳐도 화면이 안 바뀐다.
    if p == "/console" or p.startswith("/console/"):
        resp.headers["Cache-Control"] = "no-cache"
    return resp


@app.on_event("startup")
def _start_live():
    live.start()


@app.exception_handler(store.DBNotConfigured)
async def _no_db(_, e):
    return JSONResponse({"detail": str(e), "code": "no_db"}, status_code=503)


@app.exception_handler(psycopg.OperationalError)
async def _db_down(_, e):
    return JSONResponse({"detail": "DB에 접속하지 못했어요. DB 컴퓨터가 켜져 있는지, 같은 와이파이인지, .env의 DATABASE_URL을 확인해 주세요",
                         "code": "db_down"}, status_code=503)


@app.exception_handler(psycopg.Error)
async def _db_err(_, e):
    return JSONResponse({"detail": f"DB 오류: {store.mask(str(e)).splitlines()[0][:300]}"}, status_code=400)


@app.exception_handler(gitops.GitError)
async def _git_err(_, e):
    return JSONResponse({"detail": str(e), "log": e.log}, status_code=400)


@app.exception_handler(ValueError)
async def _val_err(_, e):
    return JSONResponse({"detail": str(e)}, status_code=400)


def ok(data=None):
    return Response(store.dumps({"ok": True, **(data or {})}), media_type="application/json")


def js(data):
    return Response(store.dumps(data), media_type="application/json")


# ------------------------------------------------------------------ 기본
# ------------------------------------------------------------------ 초기 세팅 (드롭다운 선택 · 연동 버튼)
@app.post("/api/checklist/choice")
def checklist_choice(request: Request, p: dict = Body(...)):
    it = next((c for c in config.load_spec().get("checklist", []) if c.get("id") == p.get("item_id")), None)
    if it and (it.get("choice") or {}).get("affects") and not is_local(request):
        raise HTTPException(403, "유형 바꾸기는 GitHub·서버 담당 노트북 편집툴(localhost)에서 해요")
    r = setup.choose(p.get("item_id", ""), p.get("option", ""), member_of(request), bool(p.get("confirm")))
    checks.invalidate()
    return js(r)


SETUP_ACTIONS = {
    "db-url": lambda p: setup.db_url(p.get("url", "")),
    "db-init": lambda p: setup.db_init(),
    "gh-status": lambda p: setup.gh_status(),
    "repo-create": lambda p: setup.repo_create(p.get("name", ""), p.get("org", "")),
    "repo-connect": lambda p: setup.repo_connect(p.get("url", "")),
    "first-push": lambda p: setup.first_push(),
    "protect": lambda p: setup.protect(),
    "invite": lambda p: setup.invite(p.get("users") or []),
    "share-text": lambda p: setup.share_text(),
    "files-make": lambda p: setup.files_make(),
}


@app.post("/api/setup/{action}", dependencies=[Depends(local_only)])
def setup_action(action: str, request: Request, p: dict = Body(default={})):
    fn = SETUP_ACTIONS.get(action)
    if not fn:
        raise HTTPException(404, "모르는 세팅 버튼이에요")
    r = fn(p)
    if action not in ("gh-status", "share-text"):
        store.log(member_of(request), "setup", f"초기 세팅: {action}")   # 값(주소 등)은 남기지 않는다
    checks.invalidate()
    return js(r)


# ------------------------------------------------------------------ Claude Code (VS Code 채팅에 붙여넣기, localhost만)
@app.post("/api/claude/open", dependencies=[Depends(local_only)])
def claude_open(p: dict = Body(...)):
    """VS Code의 Claude Code 채팅을 열고 명령을 입력칸에 채운다 (보내기는 사람이). 같은 채팅을 이어서 쓴다."""
    return js(claude_run.open_link(p.get("prompt", ""), p.get("title", ""), bool(p.get("new"))))


@app.get("/api/claude/session", dependencies=[Depends(local_only)])
def claude_session():
    return js({**claude_run.session_state(), "recent": claude_run.sessions(limit=8), "extension": claude_run.vscode_extension()})


@app.post("/api/claude/session", dependencies=[Depends(local_only)])
def claude_bind(p: dict = Body(default={})):
    return js(claude_run.bind(p.get("session") or None))


# ------------------------------------------------------------------ 실시간 공유
@app.get("/api/events")
async def events(request: Request):
    """편집툴 화면이 구독하는 알림: 팀원이 공유 파일을 바꿈(files) · 체크/이력이 바뀜(state) · 내 저장이 올라감(saved)."""
    import asyncio
    import queue as _q
    qq = live.subscribe()

    async def gen():
        loop = asyncio.get_running_loop()
        try:
            yield "retry: 3000\n\n"
            while not await request.is_disconnected():
                try:
                    ev = await loop.run_in_executor(None, qq.get, True, 15)
                    yield "data: " + json.dumps(ev, ensure_ascii=False) + "\n\n"
                except _q.Empty:
                    yield ": keep-alive\n\n"
        finally:
            live.unsubscribe(qq)
    return StreamingResponse(gen(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@app.get("/api/live/status")
def live_status():
    return js(live.status())


@app.post("/api/live/sync")
def live_sync(request: Request):
    r = live.sync_once(member_of(request))
    return js({**r, **live.status()})


@app.get("/api/live/snapshot")
def live_snapshot():
    return js(live.snapshot_diff())


@app.get("/api/live/check-db")
def live_check_db():
    """설정 탭 'DB 연결 확인': 접속 시간, 서버 버전, 공유 파일 수. 주소·비밀번호는 보여 주지 않는다."""
    import time as _t
    t0 = _t.time()
    try:
        live.ensure_schema()
        r = store.q("SELECT version() AS v, (SELECT count(*) FROM console.files WHERE NOT deleted) AS n")
        dsn = config.env("DATABASE_URL") or ""
        host = urllib.parse.urlparse(dsn).hostname or ""
        kind = "Supabase 세션 풀러" if "pooler.supabase" in host and ":5432" in dsn else "Supabase 트랜잭션 풀러" if "pooler.supabase" in host \
            else "Supabase 직접 연결(IPv6)" if host.endswith("supabase.co") else "Neon" if "neon" in host else "로컬·기타"
        return js({"ok": True, "ms": int((_t.time() - t0) * 1000), "version": r[0]["v"].split(",")[0], "files": r[0]["n"], "kind": kind})
    except store.DBNotConfigured as e:
        return js({"ok": False, "error": str(e)})
    except Exception as e:
        return js({"ok": False, "ms": int((_t.time() - t0) * 1000), "error": store.mask(str(e)).splitlines()[0][:200] if str(e) else type(e).__name__})


@app.get("/api/ping")
def ping():
    return {"ok": True, "version": VERSION, "title": config.load_spec().get("title", "")}


@app.post("/api/auth")
def auth(payload: dict = Body(...)):
    if payload.get("pin") != PIN:
        raise HTTPException(401, "PIN이 맞지 않아요")
    return {"ok": True}


@app.get("/api/meta")
def meta(request: Request):
    spec = config.load_spec()
    keys = ("name", "title", "one_liner", "type", "event", "roles", "urls", "ports", "screens", "stack", "design", "lead",
            "ai", "demo", "plan", "members", "rules")
    local = is_local(request)
    return js({"spec": {k: spec.get(k) for k in keys}, "local": local, "version": VERSION,
               "root": config.ROOT if local else None, "live": live.enabled(),
               "lan_url": f"http://{config.lan_ip()}:{request.url.port or config.CONSOLE_PORT}",
               "pin": PIN if local else None, "gh_login": gitops.gh_login() if local else None})


def _env_missing() -> list[str]:
    example = os.path.join(config.ROOT, ".env.example")
    if not os.path.exists(example):
        return []
    cur = config.read_env()
    need = [l.split("=", 1)[0].strip() for l in open(example, encoding="utf-8")
            if "=" in l and not l.lstrip().startswith("#")]
    optional = set((config.load_spec().get("env_optional") or []))
    return [k for k in need if not cur.get(k) and k not in optional]


@app.get("/api/health")
def health():
    out = {"env_missing": _env_missing()}
    try:
        store.ensure()
        out["db"] = {"ok": True}
    except Exception as e:
        out["db"] = {"ok": False, "msg": "DATABASE_URL 없음" if isinstance(e, store.DBNotConfigured) else "접속 실패"}
    for name in ("service", "frontend", "app"):
        u = config.url(name)
        if not u:
            continue
        target = u.rstrip("/") + ("/api/health" if name == "service" else "")
        r = apitest.http("GET", target, timeout=3)
        out[name] = {"ok": r["status"] > 0 and r["status"] < 500, "status": r["status"], "ms": r["ms"], "url": u,
                     "mock": r.get("mock")}
    return out


# ------------------------------------------------------------------ 체크리스트
@app.get("/api/checklist")
def get_checklist():
    return js(checks.checklist())


@app.post("/api/checklist/state")
def set_state(request: Request, p: dict = Body(...)):
    m = member_of(request)
    item_id = p["item_id"]
    fields = {k: p[k] for k in ("owner", "manual", "note", "skip_reason") if k in p}
    if "manual" in fields and fields["manual"] not in (None, "done", "partial", "todo", "skip"):
        raise ValueError("상태는 done / partial / todo / skip 중 하나예요")
    if fields.get("manual") == "skip" and not (fields.get("skip_reason") or "").strip():
        raise ValueError("건너뛰는 이유를 한 줄 적어 주세요")
    if "step" in p:
        fields["step"] = (int(p["step"]), bool(p.get("done")))
    store.set_item(item_id, m, **fields)
    title = next((i["title"] for i in checks.items() if i["id"] == item_id), item_id)
    what = []
    if "owner" in fields:
        what.append(f"담당 → {fields['owner'] or '없음'}")
    if "manual" in fields:
        what.append({"done": "완료 표시", "partial": "일부 표시", "todo": "아직 표시", "skip": f"건너뜀 ({fields.get('skip_reason', '')})",
                     None: "자동 판단으로"}[fields["manual"]])
    if "step" in fields:
        what.append(f"단계 {fields['step'][0] + 1} {'완료' if fields['step'][1] else '취소'}")
    if "note" in fields:
        what.append("메모")
    store.log(m, "checklist", f"[{title}] " + ", ".join(what))
    return ok()


@app.post("/api/checklist/add")
def add_item(request: Request, p: dict = Body(...)):
    m = member_of(request)
    title = (p.get("title") or "").strip()
    if not title:
        raise ValueError("할 일을 적어 주세요")
    item_id = "x-" + re.sub(r"[^a-z0-9]+", "-", os.urandom(3).hex())
    store.add_extra(item_id, p.get("role", "plan"), p.get("stage", "완성"), title, p.get("detail", ""), m)
    if p.get("owner"):
        store.set_item(item_id, m, owner=p["owner"])
    store.log(m, "checklist", f"할 일 추가: {title}")
    return ok({"item_id": item_id})


@app.post("/api/checklist/delete")
def del_item(request: Request, p: dict = Body(...)):
    store.delete_extra(p["item_id"])
    store.log(member_of(request), "checklist", f"할 일 삭제: {p.get('title', p['item_id'])}")
    return ok()


@app.post("/api/checklist/refresh")
def refresh():
    checks.invalidate(all_apis=True)  # '새로 확인' 버튼: AI API까지 다시 확인
    return ok()


# ------------------------------------------------------------------ 팀원 · 프로필 · 이력
@app.get("/api/members")
def get_members():
    try:
        return js(store.members())
    except Exception:   # DB 없이 체험할 때: project.json 명단만 보여 준다 (저장은 DB가 있어야 함)
        return js([{"name": m["name"], "roles": m.get("roles", []), "github": m.get("github", ""), "avatar_url": "",
                    "git_names": [], "prefs": {}} for m in config.load_spec().get("members", [])])


@app.post("/api/members")
def save_member(request: Request, p: dict = Body(...)):
    name = (p.get("name") or "").strip()
    if not name:
        raise ValueError("이름을 적어 주세요")
    store.upsert_member(name, roles=p.get("roles"), git_names=p.get("git_names"), prefs=p.get("prefs"))
    if p.get("log", True):
        store.log(member_of(request), "member", f"{name} 프로필 저장")
    return ok()


@app.post("/api/members/delete")
def del_member(request: Request, p: dict = Body(...)):
    store.delete_member(p["name"])
    store.log(member_of(request), "member", f"팀원 삭제: {p['name']}")
    return ok()


@app.post("/api/profile/github")
def link_github(request: Request, p: dict = Body(...)):
    """GitHub 아이디 연결. 공개 프로필을 읽어 아이디가 맞는지 확인하고 프로필 사진을 가져온다."""
    name, gh = p["name"], (p.get("github") or "").strip().lstrip("@")
    avatar, verified = "", False
    if gh:
        if not re.match(r"^[A-Za-z0-9-]{1,39}$", gh):
            raise ValueError("GitHub 아이디 모양이 아니에요")
        try:
            req = urllib.request.Request(f"https://api.github.com/users/{gh}", headers={"User-Agent": "team-console"})
            with urllib.request.urlopen(req, timeout=6) as r:
                data = json.loads(r.read())
                avatar, verified, gh = data.get("avatar_url", ""), True, data.get("login", gh)
        except urllib.error.HTTPError as e:
            if e.code == 404:
                raise ValueError(f"GitHub에 '{gh}' 아이디가 없어요")
        except Exception:
            pass  # 인터넷이 안 되면 확인 없이 저장
    store.upsert_member(name, github=gh, avatar_url=avatar)
    store.log(member_of(request), "member", f"{name} GitHub 연결: {gh or '해제'}")
    return ok({"github": gh, "avatar_url": avatar, "verified": verified})


@app.get("/api/activity")
def get_activity(member: str | None = None, limit: int = 40):
    try:
        return js(store.activity(min(limit, 200), member))
    except Exception:
        return js([])


# ------------------------------------------------------------------ 작은 공유 값 (화면 상태, 시연 체크 등)
KV_RE = re.compile(r"^(screens|demo|plan|design|ui|ai)\.[\w.\-]{1,60}$")


@app.get("/api/kv/{key}")
def kv_get(key: str):
    if not KV_RE.match(key):
        raise ValueError("허용되지 않은 키")
    return js({"value": store.kv_get(key)})


@app.post("/api/kv/{key}")
def kv_set(key: str, request: Request, p: dict = Body(...)):
    if not KV_RE.match(key):
        raise ValueError("허용되지 않은 키")
    store.kv_set(key, p.get("value"), member_of(request))
    if p.get("log"):
        store.log(member_of(request), key.split(".")[0], p["log"])
    return ok()


# ------------------------------------------------------------------ 기획
@app.get("/api/decisions")
def get_decisions():
    return js(store.decisions())


@app.post("/api/decisions")
def add_decision(request: Request, p: dict = Body(...)):
    if not (p.get("title") or "").strip():
        raise ValueError("무엇을 정했는지 적어 주세요")
    m = member_of(request)
    store.add_decision(m, p["title"].strip(), p.get("body", ""), p.get("reason", ""))
    store.log(m, "plan", f"결정 기록: {p['title'].strip()}")
    return ok()


@app.post("/api/decisions/delete")
def del_decision(request: Request, p: dict = Body(...)):
    store.delete_decision(int(p["decision_id"]))
    store.log(member_of(request), "plan", "결정 기록 삭제")
    return ok()


@app.post("/api/decisions/export")
def export_decisions(request: Request):
    rows = list(reversed(store.decisions()))
    lines = ["# 결정 기록", "", "> 편집툴 '기획 > 결정 기록'에서 내보냄. 발표·회고의 '주요 결정' 근거로 쓴다.", "",
             "| 날짜 | 결정 | 내용 | 이유 | 기록 |", "|---|---|---|---|---|"]
    for r in rows:
        cell = lambda s: (s or "").replace("|", "\\|").replace("\n", " ")
        lines.append(f"| {r['at']:%m-%d %H:%M} | {cell(r['title'])} | {cell(r['body'])} | {cell(r['reason'])} | {r['member'] or ''} |")
    path = config.safe_path("docs/decisions.md")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")
    store.log(member_of(request), "plan", "결정 기록을 docs/decisions.md로 내보냄")
    return ok({"path": "docs/decisions.md"})


@app.get("/api/docs")
def docs_list():
    return js(tools.docs_list())


@app.get("/api/doc")
def doc(path: str):
    try:
        return js(tools.doc(path))
    except FileNotFoundError:
        raise HTTPException(404, f"{path} 파일이 없어요")


# ------------------------------------------------------------------ API 계약 · 시험대
@app.get("/api/contract")
def contract():
    return js({"apis": apitest.contract_status(), "service": config.url("service")})


@app.post("/api/apitest")
def apitest_run(request: Request, p: dict = Body(...)):
    try:
        r = apitest.run(p["id"], p.get("query"), p.get("body"))
    except KeyError:
        raise HTTPException(404, "그런 계약이 없어요")
    store.log(member_of(request), "api", f"API 시험: {p['id']} → {r.get('status')} {'계약 맞음' if r.get('contract_ok') else '계약 다름'}")
    return js(r)


# ------------------------------------------------------------------ DB
@app.get("/api/db/tables")
def db_tables():
    return js(tools.tables())


@app.get("/api/db/rows")
def db_rows(schema: str, table: str, limit: int = 100):
    return js(tools.rows(schema, table, limit))


@app.post("/api/db/sql")
def db_sql(p: dict = Body(...)):
    return js(tools.run_sql(p.get("sql", "")))


@app.get("/api/db/quality")
def db_quality(schema: str, table: str):
    return js(tools.quality(schema, table))


# ------------------------------------------------------------------ 디자인
@app.get("/api/design/tokens")
def tokens():
    return js(tools.tokens_read())


@app.post("/api/design/tokens")
def tokens_save(request: Request, p: dict = Body(...)):
    r = tools.tokens_save(p.get("values") or {})
    store.log(member_of(request), "design", f"디자인 토큰 {len(p.get('values') or {})}개 저장 ({r['file']})")
    return js(r)


# ------------------------------------------------------------------ 디자인·문구·피드백 (저장소 파일 → AI가 읽음)
@app.get("/api/design/screens")
def design_screens():
    return js(files.screens())


@app.post("/api/design/screens")
def design_screen_save(request: Request, p: dict = Body(...)):
    m = member_of(request)
    r = files.screen_save(p["id"], m, status=p.get("status"), figma=p.get("figma"), notes=p.get("notes"), owner=p.get("owner"))
    store.log(m, "design", f"화면 '{p['id']}' 저장" + (f" → {p['status']}" if p.get("status") else ""))
    return js(r)


@app.get("/api/design/links")
def design_links():
    return js(files.links())


@app.post("/api/design/links")
def design_link_add(request: Request, p: dict = Body(...)):
    m = member_of(request)
    r = files.link_add(p.get("name", ""), p.get("url", ""), p.get("kind", "file"), m)
    store.log(m, "design", f"링크 추가: {r['name']}")
    return js(r)


@app.post("/api/design/links/delete")
def design_link_del(request: Request, p: dict = Body(...)):
    files.link_delete(p["file"])
    store.log(member_of(request), "design", "링크 삭제")
    return ok()


@app.get("/api/design/assets")
def design_assets():
    return js(files.assets())


@app.post("/api/design/assets")
def design_asset_upload(request: Request, p: dict = Body(...)):
    m = member_of(request)
    r = files.asset_upload(p["screen"], p["name"], p.get("ext", ""), p.get("data", ""), p.get("label", ""), p.get("state", ""), m)
    store.log(m, "design", f"이미지 올림: {r['file']} ({r['size'] // 1024}KB)")
    return js(r)


@app.post("/api/design/assets/delete")
def design_asset_del(request: Request, p: dict = Body(...)):
    files.asset_delete(p["meta"])
    store.log(member_of(request), "design", f"이미지 삭제: {p['meta']}")
    return ok()


@app.get("/api/design/asset-file")
def design_asset_file(path: str):
    p = files.asset_path(path)
    if not os.path.exists(p):
        raise HTTPException(404, "파일이 없어요")
    return FileResponse(p, headers={"Cache-Control": "no-cache"})


@app.get("/api/design/feedback-image")
def design_feedback_image(path: str):
    if not re.match(r"^design/feedback/[\w\-]+\.png$", path or ""):
        raise HTTPException(400, "피드백 캡처 파일이 아니에요")
    p = config.safe_path(path)
    if not os.path.exists(p):
        raise HTTPException(404, "파일이 없어요")
    return FileResponse(p, headers={"Cache-Control": "no-cache"})


@app.get("/api/design/copy")
def design_copy():
    return js(files.copy_read())


@app.post("/api/design/copy")
def design_copy_save(request: Request, p: dict = Body(...)):
    files.copy_save(p["screen"], p.get("texts") or {})
    store.log(member_of(request), "design", f"문구 저장: {p['screen']} ({len(p.get('texts') or {})}개)")
    return ok()


@app.get("/api/design/feedback")
def design_feedback(status: str | None = None):
    return js(files.feedback(status))


@app.post("/api/design/feedback")
def design_feedback_add(request: Request, p: dict = Body(...)):
    m = member_of(request)
    r = files.feedback_add(p, m)
    store.log(m, "design", f"화면 피드백 [{r['screen']}] {r['text'][:40]}")
    return js(r)


@app.post("/api/design/feedback/status")
def design_feedback_status(request: Request, p: dict = Body(...)):
    m = member_of(request)
    r = files.feedback_set(p["id"], p.get("status", "done"), m)
    store.log(m, "design", f"피드백 {'처리' if r['status'] == 'done' else r['status']}: {r['text'][:40]}")
    return js(r)


@app.get("/api/design/lint")
def design_lint():
    return js(files.token_lint())


# ------------------------------------------------------------------ 접속 중 · 통합 명령
@app.post("/api/presence")
def presence(request: Request, p: dict = Body(...)):
    m = member_of(request)
    if not m:
        return js([])
    try:
        store.ensure()
    except Exception:
        return js([])
    host = "팀 서버" if is_local(request) and not p.get("laptop") else (p.get("host") or "")
    return js(store.ping(m, p.get("page", ""), host))


@app.get("/api/integrate")
def integrate_prompt():
    return js(integrate.build())


# ------------------------------------------------------------------ 일정 · 타임아웃 (팀 공유 DB, 없으면 project.json)
@app.get("/api/schedule")
def get_schedule():
    sp = config.load_spec()
    base = {**(sp.get("event") or {}), "stage_deadlines": sp.get("stage_deadlines", {}), "alerts": sp.get("alerts", [30, 10])}
    try:
        kv = store.kv_get("plan.schedule")
        return js({**base, **(kv or {}), "store": "db" if kv else "project.json"})
    except Exception:
        return js({**base, "store": "project.json"})


@app.post("/api/schedule")
def save_schedule(request: Request, p: dict = Body(...)):
    data = {"name": (p.get("name") or "").strip(), "start": p.get("start") or "", "end": p.get("end") or "",
            "milestones": [{"at": m["at"], "label": m.get("label", "")} for m in p.get("milestones", []) if m.get("at")],
            "stage_deadlines": {k: v for k, v in (p.get("stage_deadlines") or {}).items() if v},
            "alerts": sorted({int(x) for x in (p.get("alerts") or [30, 10]) if str(x).isdigit()}, reverse=True)}
    m = member_of(request)
    try:
        store.kv_set("plan.schedule", data, m)
        where = "db"
    except Exception:   # DB 없이 체험할 때: project.json에 저장 (PR로 공유)
        sp = json.loads(json.dumps(config.load_spec()))
        sp["event"] = {k: data[k] for k in ("name", "start", "end", "milestones")}
        sp["stage_deadlines"], sp["alerts"] = data["stage_deadlines"], data["alerts"]
        config.save_spec(sp)
        where = "project.json"
    store.log(m, "plan", "일정 저장")
    return ok({"store": where})


# ------------------------------------------------------------------ 기획: 요구사항 · 기능정의서 · IA
@app.get("/api/spec")
def get_spec():
    return js({**spec.load(), "check": spec.check()})


@app.post("/api/spec/requirements")
def save_requirements(request: Request, p: dict = Body(...)):
    spec.save_requirements(p.get("rows") or [])
    store.log(member_of(request), "plan", f"요구사항정의서 저장 ({len(p.get('rows') or [])}줄)")
    return js({**spec.load(), "check": spec.check()})


@app.post("/api/spec/features")
def save_features(request: Request, p: dict = Body(...)):
    spec.save_features(p)
    store.log(member_of(request), "plan", f"기능정의서 저장 ({len(p.get('features') or [])}개)")
    return js({**spec.load(), "check": spec.check()})


def _apply_ia_quiet(request: Request) -> dict | None:
    """IA가 바뀌면 화면 목록·화면 파일·체크리스트를 바로 따라가게 한다 (화면 ID가 하나도 없으면 건너뜀)."""
    try:
        r = spec.apply_ia(member_of(request))
    except ValueError:
        return None
    checks.invalidate()
    if r["added"] or r["hidden"] or r["renamed"]:
        store.log(member_of(request), "plan", f"IA → 화면 반영: 새 화면 {len(r['added'])} · 이름 바뀜 {len(r['renamed'])} · IA에서 빠짐 {len(r['hidden'])}")
    return r


@app.post("/api/spec/ia")
def save_ia(request: Request, p: dict = Body(...)):
    spec.save_ia(p)
    store.log(member_of(request), "plan", f"IA 저장 (탭 {len(p.get('tabs') or [])} · 화면 {len(p.get('menu') or [])})")
    return js({**spec.load(), "check": spec.check(), "applied": _apply_ia_quiet(request)})


@app.post("/api/spec/apply")
def apply_ia(request: Request):
    r = spec.apply_ia(member_of(request))
    store.log(member_of(request), "plan", f"IA를 화면에 반영: 화면 {r['screens']}개 (새 화면 {len(r['added'])}개)")
    checks.invalidate()
    return js(r)


@app.post("/api/spec/import")
def import_xlsx(p: dict = Body(...)):
    raw = base64.b64decode((p.get("data") or "").split(",", 1)[-1])
    return js(spec.import_xlsx(raw))


@app.post("/api/spec/import/apply")
def import_apply(request: Request, p: dict = Body(...)):
    r = spec.apply_import(p.get("data") or {}, p.get("parts") or [])
    store.log(member_of(request), "plan", "엑셀 가져오기: " + ", ".join(r["done"]))
    if "ia" in (p.get("parts") or []):
        r["applied"] = _apply_ia_quiet(request)
    return js(r)


# ------------------------------------------------------------------ 컴포넌트 (이미지·링크 → 코드)
@app.get("/api/design/components")
def get_components():
    return js(files.components())


@app.post("/api/design/components")
def save_component(request: Request, p: dict = Body(...)):
    r = files.component_save(p, member_of(request))
    store.log(member_of(request), "design", f"컴포넌트 저장: {r['name']} ({r['file_name']})")
    return js(r)


@app.post("/api/design/components/delete")
def del_component(request: Request, p: dict = Body(...)):
    files.component_delete(p["meta"])
    store.log(member_of(request), "design", "컴포넌트 삭제")
    return ok()


@app.post("/api/design/components/prompt")
def component_prompt(p: dict = Body(...)):
    return js({"prompt": files.component_prompt(p.get("names") or None)})


@app.post("/api/design/feedback/prompt")
def feedback_prompt(p: dict = Body(...)):
    ids_ = set(p.get("ids") or [])
    items = [f for f in files.feedback() if not ids_ or f["id"] in ids_]
    return js({"prompt": files.feedback_prompt(items)})


# ------------------------------------------------------------------ 미리보기 프록시
# 화면 개발 서버를 편집툴과 같은 주소로 보여 준다 → 편집툴이 미리보기 안의 요소를 알아내고 캡처할 수 있다 (브라우저 보안: 같은 출처만 접근)
@app.get("/preview/{path:path}", include_in_schema=False)
def preview_proxy(path: str, request: Request):
    sp = config.load_spec()
    kind = "app" if (sp.get("stack") or {}).get("frontend_dir") == "app" else "frontend"
    base = config.url(kind)
    if not base:
        raise HTTPException(404, "project.json urls에 화면 주소가 없어요")
    target = base.rstrip("/") + "/" + path + (("?" + request.url.query) if request.url.query else "")
    try:
        with urllib.request.urlopen(urllib.request.Request(target, headers={"Accept": request.headers.get("accept", "*/*")}), timeout=10) as r:
            body, ctype, status = r.read(), r.headers.get("Content-Type", "application/octet-stream"), r.status
    except urllib.error.HTTPError as e:
        body, ctype, status = e.read(), e.headers.get("Content-Type", "text/plain"), e.code
    except Exception:
        return Response("화면 개발 서버에 연결하지 못했어요. 켜져 있는지 확인해 주세요.", status_code=502, media_type="text/plain; charset=utf-8")
    return Response(body, status_code=status, media_type=ctype, headers={"Cache-Control": "no-cache"})


# ------------------------------------------------------------------ AI
@app.get("/api/ai/prompts")
def ai_prompts():
    return js(tools.prompts())


@app.post("/api/ai/prompts")
def ai_prompt_save(request: Request, p: dict = Body(...)):
    tools.prompt_save(p["name"], p.get("text", ""))
    store.log(member_of(request), "ai", f"프롬프트 저장: {p['name']}")
    return ok()


@app.post("/api/ai/try")
def ai_try(request: Request, p: dict = Body(...)):
    return js(tools.ai_try(p.get("message", ""), p.get("extra"), member_of(request)))


@app.get("/api/ai/evals")
def ai_evals():
    try:
        hist = store.kv_get("ai.eval_history", []) or []
    except Exception:
        hist = []
    return js({"cases": tools.evals_read(), "history": hist})


@app.post("/api/ai/evals")
def ai_evals_save(request: Request, p: dict = Body(...)):
    tools.evals_save(p.get("cases") or [])
    store.log(member_of(request), "ai", f"평가 세트 저장 ({len(p.get('cases') or [])}개)")
    return ok()


@app.post("/api/ai/evals/run")
def ai_evals_run(request: Request):
    r = tools.evals_run(member_of(request))
    s = r["summary"]
    store.log(member_of(request), "ai", f"평가 실행: {s['passed']}/{s['total']} 통과, 평균 {s['avg_ms']}ms" + (" (mock)" if s["mock"] else ""))
    return js(r)


@app.get("/api/ai/runs")
def ai_runs():
    try:
        return js(store.ai_runs())
    except Exception:
        return js([])


# ------------------------------------------------------------------ 깃허브 (팀 서버 컴퓨터에서만)
G = [Depends(local_only)]


@app.get("/api/git/status", dependencies=G)
def git_status(fetch: bool = False):
    return js(gitops.status(fetch))


@app.get("/api/git/diff", dependencies=G)
def git_diff(path: str):
    return js(gitops.diff(path))


def _git_guard():
    try:
        live.prepare_git()
    except RuntimeError as e:
        raise gitops.GitError(str(e), [])


@app.post("/api/git/snapshot", dependencies=G)
def git_snapshot(request: Request, p: dict = Body(default={})):
    """실시간 공유 파일(DB 최신본)만 골라 한 번에 기록한다 → 업로드 → PR. 배포 전에 main을 최신 공유본으로 맞추는 용도."""
    live.sync_once(member_of(request))
    paths = live.changed_for_snapshot()
    if not paths:
        return js({"ok": True, "paths": [], "log": [], "message": "올릴 변경이 없어요 (지금 브랜치에 이미 최신 공유본)"})
    msg = p.get("message") or f"docs: 공유본 스냅샷 (기획·디자인 {len(paths)}개, 편집툴)"
    r = gitops.commit(paths, msg)
    store.log(member_of(request), "git", f"공유본 스냅샷 기록: 파일 {len(paths)}개")
    checks.invalidate()
    return js({**r, "paths": paths})


def is_lead(request: Request) -> bool:
    """GitHub·서버 담당(project.json lead, 설정 탭에서 고름)인지. 작업자 고르기 기준이라 인증은 아니다 → 진짜 보호는 GitHub main 보호 규칙."""
    lead = config.load_spec().get("lead")
    return bool(lead) and member_of(request) == lead


@app.post("/api/team/lead")
def set_lead(request: Request, p: dict = Body(...)):
    name = (p.get("name") or "").strip()
    spec = config.load_spec()
    names = {m["name"] for m in spec.get("members", [])}
    try:
        names |= {m["name"] for m in store.members()}
    except Exception:
        pass
    if name and name not in names:
        raise ValueError("팀원 목록에 있는 이름을 골라 주세요")
    spec["lead"] = name or None
    config.save_spec(spec)
    store.log(member_of(request), "team", f"GitHub·서버 담당: {name or '없음'}")
    checks.invalidate()
    return ok({"lead": spec["lead"]})


@app.post("/api/git/pr", dependencies=G)
def git_pr(request: Request, p: dict = Body(...)):
    r = gitops.pr_create(p.get("title", ""), p.get("body", ""))
    store.log(member_of(request), "git", f"PR 만들기: {p.get('title', '')[:80]}")
    checks.invalidate()
    return js(r)


@app.post("/api/git/pr/merge", dependencies=G)
def git_pr_merge(request: Request, p: dict = Body(...)):
    if not is_lead(request):
        raise HTTPException(403, "병합은 GitHub·서버 담당만 해요 (설정 탭에서 지정)")
    # gh pr merge --delete-branch는 지금 브랜치가 그 PR이면 main으로 옮기고 pull한다 → 다른 git 버튼처럼 동기화를 멈추고 감싼다
    _git_guard()
    try:
        r = gitops.pr_merge(int(p.get("number") or 0), p.get("method") or "squash")
    finally:
        live.after_git()
    store.log(member_of(request), "git", f"PR #{p.get('number')} 병합")
    checks.invalidate()
    return js(r)


@app.post("/api/git/suggest-message", dependencies=G)
def git_suggest_message(request: Request, p: dict = Body(default={})):
    """고른 파일 + 브랜치의 체크리스트 항목 + 마지막 커밋 뒤 내 편집툴 작업 이력으로 커밋 메시지 초안"""
    from . import commitmsg
    return js(commitmsg.suggest(p.get("paths") or [], member_of(request)))


@app.post("/api/git/commit", dependencies=G)
def git_commit(request: Request, p: dict = Body(...)):
    main_edit = bool(p.get("main_edit"))
    if main_edit and not is_lead(request):
        raise HTTPException(403, "main 편집은 GitHub·서버 담당만 해요 (설정 탭에서 지정)")
    r = gitops.commit(p.get("paths") or [], p.get("message", ""), allow_main=main_edit)
    store.log(member_of(request), "git", f"기록(커밋): {p.get('message', '')} · 파일 {len(p.get('paths') or [])}개")
    checks.invalidate()
    return js(r)


@app.post("/api/git/push", dependencies=G)
def git_push(request: Request, p: dict = Body(default={})):
    main_edit = bool(p.get("main_edit"))
    if main_edit and not is_lead(request):
        raise HTTPException(403, "main 업로드는 GitHub·서버 담당만 해요")
    r = gitops.push(allow_main=main_edit)
    store.log(member_of(request), "git", "업로드(push)")
    return js(r)


@app.post("/api/git/pull", dependencies=G)
def git_pull(request: Request):
    _git_guard()
    try:
        r = gitops.pull()
    finally:
        live.after_git()
    store.log(member_of(request), "git", "불러오기(pull)")
    checks.invalidate()
    return js(r)


@app.post("/api/git/update", dependencies=G)
def git_update(request: Request):
    _git_guard()
    try:
        r = gitops.update_from_main()
    finally:
        live.after_git()
    store.log(member_of(request), "git", "최신 main 받기")
    checks.invalidate()
    return js(r)


@app.post("/api/git/branch", dependencies=G)
def git_branch(request: Request, p: dict = Body(...)):
    r = gitops.new_branch(p.get("name", ""))
    store.log(member_of(request), "git", f"새 브랜치: {p.get('name')}")
    return js(r)


@app.post("/api/git/switch", dependencies=G)
def git_switch(request: Request, p: dict = Body(...)):
    _git_guard()
    try:
        r = gitops.switch(p.get("name", ""))
    finally:
        live.after_git()
    store.log(member_of(request), "git", f"브랜치 이동: {p.get('name')}")
    checks.invalidate()
    return js(r)


@app.get("/api/git/prs")
def git_prs(force: bool = False):
    return js({"prs": gitops.prs(force), "gh": gitops.gh_available()})


@app.get("/api/git/authors", dependencies=G)
def git_authors():
    return js(gitops.authors())


# ------------------------------------------------------------------ 화면
@app.get("/", include_in_schema=False)
def root():
    return RedirectResponse("/console/")


app.mount("/console", StaticFiles(directory=os.path.join(os.path.dirname(__file__), "static"), html=True), name="console")
