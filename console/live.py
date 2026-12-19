"""
실시간 공유 — 기획·디자인 입력 파일을 공유 PostgreSQL(console.files)과 내 폴더 사이에서 계속 맞춘다.

  원본은 DB, 내 폴더는 사본이다. 사본이 있어야 각자의 AI(Claude Code·VS Code)가 git 없이 최신 기획을 읽는다.

  - 내가(편집툴이든 AI든) 공유 파일을 고치면 → 몇 초 안에 DB로 올라가고 팀원 폴더에 내려간다
  - 팀원이 고친 것은 → 5초마다(CONSOLE_SYNC_SEC) DB의 rev를 보고 내 폴더에 쓴다 → 화면에 알림(SSE)
  - git pull·브랜치 이동으로 예전 내용이 덮이면 → 예전 버전임을 알아보고 DB 최신본으로 되돌린다 (올리지 않음)
  - 둘이 거의 동시에 고치면 → 먼저 DB에 들어간 쪽이 이기고, 진 쪽 내용은 .console/conflicts/에 남긴다
  - 지우기는 편집툴 버튼(live.delete)으로만 퍼진다. 브랜치 이동으로 파일이 사라지면 다시 받아 온다

DB가 없으면(.env에 DATABASE_URL 없음) 아무것도 하지 않는다 — 혼자 쓰는 모드.
LISTEN/NOTIFY 대신 짧은 주기 조회를 쓴다: Supabase·Neon의 풀러(트랜잭션 모드)에서도 그대로 동작하게.
"""
from __future__ import annotations

import fnmatch
import hashlib
import json
import os
import queue
import threading
import time

from . import config, store

SCHEMA_SQL = """
CREATE SEQUENCE IF NOT EXISTS console.file_rev_seq;
CREATE TABLE IF NOT EXISTS console.files (
    path        TEXT PRIMARY KEY,
    sha         TEXT NOT NULL,
    content     BYTEA NOT NULL,
    deleted     BOOLEAN NOT NULL DEFAULT false,
    rev         BIGINT NOT NULL,
    updated_by  TEXT,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS files_rev ON console.files(rev);
CREATE TABLE IF NOT EXISTS console.file_revs (
    path        TEXT NOT NULL,
    rev         BIGINT NOT NULL,
    sha         TEXT NOT NULL,
    updated_by  TEXT,
    at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (path, rev)
);
"""

MAX_BYTES = 3 * 1024 * 1024
STATE_DIR = ".console"
SKIP_NAMES = {".gitkeep", ".DS_Store", "Thumbs.db"}
# 팀원 변경을 받으러 DB를 보는 주기(초). DB가 해외에 있으면 한 번 맞추는 데 1초 넘게 걸려서,
# 1.5초마다 돌면 편집툴이 쉬지 못하고 다른 요청이 줄을 선다 → 기본 5초 (.env CONSOLE_SYNC_SEC로 바꿈).
# 내가 저장한 것은 kick()으로 바로 올라가니 이 주기와 상관없다.
INTERVAL = max(1.0, float(config.env("CONSOLE_SYNC_SEC") or 5))

_lock = threading.RLock()
_subs_lock = threading.Lock()   # 알림 구독 목록 전용. 동기화(_lock, DB 왕복 수 초)와 분리해야 SSE 연결이 서버 전체를 멈추지 않는다
_wake = threading.Event()
# git 버튼(pull·최신 main 받기·브랜치 이동·PR 병합)이 내 폴더 파일을 바꾸는 동안은 동기화를 멈춘다.
# 멈추지 않으면 git이 잠깐 꺼내 놓은 예전 파일(DB 이력에 없는 줄바꿈 모양 등)을 '새 편집'으로 보고 DB에 올려
# 팀 최신본을 덮어쓴다 (12/19 project.json 사고 2번). 값: git 작업을 시작한 시각, 0이면 작업 없음.
_git_busy = {"since": 0.0}
GIT_BUSY_MAX = 300  # git이 멈춰도 5분 뒤에는 동기화를 다시 돈다
_subs: list[queue.Queue] = []
_status = {"enabled": False, "ok": None, "error": "", "last_sync": None, "last_rev": 0, "uploaded": 0, "downloaded": 0,
           "conflicts": [], "reverted": 0, "started": False}
_member_hint = {"name": None}


# ------------------------------------------------------------------ 어떤 파일이 '실시간 공유'인가
def patterns() -> list[str]:
    """project.json·기획 문서·디자인 입력·문구·버튼 이미지·컴포넌트 목록·토큰·AI 프롬프트. 코드 파일은 git으로만."""
    spec = config.load_spec()
    front = (spec.get("stack") or {}).get("frontend_dir") or "frontend"
    pats = ["project.json", "docs/spec/*", "design/*", f"{front}/copy/*", f"{front}/assets/ui/*",
            f"{front}/components/index.json", "ai/prompts/*", "ai/evals.json"]
    tok = (spec.get("design") or {}).get("tokens_file")
    pats.append(tok or f"{front}/tokens.css")
    pats += spec.get("live_extra") or []
    return pats


def is_live(rel: str) -> bool:
    rel = rel.replace("\\", "/")
    if os.path.basename(rel) in SKIP_NAMES or rel.startswith(STATE_DIR + "/"):
        return False
    return any(fnmatch.fnmatch(rel, p) or (p.endswith("/*") and rel.startswith(p[:-1])) for p in patterns())


def _walk() -> dict[str, str]:
    """내 폴더의 공유 파일 목록 → {상대 경로: 절대 경로}"""
    out = {}
    roots = {p.split("/*")[0].split("*")[0].rstrip("/") for p in patterns()}
    for r in roots:
        ab = os.path.join(config.ROOT, r)
        if os.path.isfile(ab):
            rel = r.replace("\\", "/")
            if is_live(rel):
                out[rel] = ab
            continue
        for dp, dns, fns in os.walk(ab):
            dns[:] = [d for d in dns if not d.startswith(".") and d not in ("node_modules", "__pycache__")]
            for fn in fns:
                full = os.path.join(dp, fn)
                rel = os.path.relpath(full, config.ROOT).replace("\\", "/")
                if is_live(rel) and os.path.getsize(full) <= MAX_BYTES:
                    out[rel] = full
    return out


def _sha(b: bytes) -> str:
    return hashlib.sha256(b).hexdigest()


# ------------------------------------------------------------------ 내 동기화 상태 (.console/sync.json, git에 안 올림)
def _state_path() -> str:
    return os.path.join(config.ROOT, STATE_DIR, "sync.json")


def _load_state() -> dict:
    try:
        with open(_state_path(), encoding="utf-8") as f:
            st = json.load(f)
        if st.get("db") != _db_id():
            return {"db": _db_id(), "last_rev": 0, "files": {}}
        return st
    except (OSError, ValueError):
        return {"db": _db_id(), "last_rev": 0, "files": {}}


def _save_state(st: dict) -> None:
    os.makedirs(os.path.dirname(_state_path()), exist_ok=True)
    tmp = _state_path() + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(st, f, ensure_ascii=False)
    os.replace(tmp, _state_path())


def _db_id() -> str:
    """DB를 바꾸면(개발용 → 시연용) 동기화 기록을 새로 시작한다. 주소 자체는 남기지 않는다."""
    return _sha((config.env("DATABASE_URL") or "").encode())[:12]


# ------------------------------------------------------------------ 알림 (편집툴 화면의 SSE로)
def subscribe() -> queue.Queue:
    qq: queue.Queue = queue.Queue(maxsize=200)
    with _subs_lock:
        _subs.append(qq)
    return qq


def unsubscribe(qq: queue.Queue) -> None:
    with _subs_lock:
        if qq in _subs:
            _subs.remove(qq)


def publish(event: dict) -> None:
    with _subs_lock:
        for qq in list(_subs):
            try:
                qq.put_nowait(event)
            except queue.Full:
                pass


def kick(member: str | None = None) -> None:
    """편집툴이 파일을 쓴 직후 부른다 → 다음 주기를 기다리지 않고 바로 올린다."""
    if member:
        _member_hint["name"] = member
    _wake.set()


def status() -> dict:
    return {**_status, "conflicts": _status["conflicts"][-10:]}


def enabled() -> bool:
    try:
        dsn = config.env("DATABASE_URL")
        return bool(dsn) and not any(x in dsn for x in ("계정", "비밀번호", "DB이름"))
    except Exception:
        return False


# ------------------------------------------------------------------ DB
def _conn():
    c = store.connect()
    return c


_schema_ok = threading.Event()


def ensure_schema() -> None:
    store.ensure()
    if _schema_ok.is_set():
        return
    import psycopg
    for attempt in range(3):
        try:
            with _conn() as c:
                c.execute(SCHEMA_SQL)
            _schema_ok.set()
            return
        except (psycopg.errors.UniqueViolation, psycopg.errors.DuplicateObject, psycopg.errors.DuplicateTable):
            if attempt == 2:
                raise
            time.sleep(0.5 + attempt)


def _write_local(rel: str, data: bytes) -> None:
    ab = os.path.join(config.ROOT, rel)
    os.makedirs(os.path.dirname(ab) or ".", exist_ok=True)
    tmp = ab + ".live-tmp"
    with open(tmp, "wb") as f:
        f.write(data)
    os.replace(tmp, ab)


def _read_local(ab: str) -> bytes | None:
    try:
        with open(ab, "rb") as f:
            return f.read()
    except OSError:
        return None


def _save_conflict(rel: str, data: bytes, who: str | None) -> str:
    stamp = time.strftime("%m%d-%H%M%S")
    dst = os.path.join(config.ROOT, STATE_DIR, "conflicts", f"{rel.replace('/', '__')}.{stamp}")
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    with open(dst, "wb") as f:
        f.write(data)
    _status["conflicts"].append({"path": rel, "kept": os.path.relpath(dst, config.ROOT).replace("\\", "/"), "winner": who,
                                 "at": time.strftime("%H:%M:%S")})
    return dst


def _upload(c, rel: str, data: bytes, base_rev: int | None, member: str | None) -> int | None:
    """base_rev가 DB와 같을 때만 올린다(낙관적 잠금). 성공하면 새 rev, 진 경우 None."""
    sha = _sha(data)
    if base_rev is None:
        row = c.execute("""INSERT INTO console.files(path, sha, content, rev, updated_by)
                           VALUES (%s,%s,%s,nextval('console.file_rev_seq'),%s)
                           ON CONFLICT (path) DO NOTHING RETURNING rev""", (rel, sha, data, member)).fetchone()
    else:
        row = c.execute("""UPDATE console.files SET sha=%s, content=%s, deleted=false, rev=nextval('console.file_rev_seq'),
                           updated_by=%s, updated_at=now() WHERE path=%s AND rev=%s RETURNING rev""",
                        (sha, data, member, rel, base_rev)).fetchone()
    if not row:
        return None
    c.execute("INSERT INTO console.file_revs(path, rev, sha, updated_by) VALUES (%s,%s,%s,%s) ON CONFLICT DO NOTHING",
              (rel, row["rev"], sha, member))
    return row["rev"]


def delete(rel: str, member: str | None) -> None:
    """편집툴에서 지운 파일만 팀 전체에서 지운다."""
    rel = rel.replace("\\", "/")
    ab = os.path.join(config.ROOT, rel)
    if os.path.exists(ab):
        os.remove(ab)
    if not enabled() or not is_live(rel):
        return
    try:
        with _lock, _conn() as c:
            row = c.execute("""UPDATE console.files SET deleted=true, content='', sha='', rev=nextval('console.file_rev_seq'),
                               updated_by=%s, updated_at=now() WHERE path=%s RETURNING rev""", (member, rel)).fetchone()
            if row:
                st = _load_state()
                st["files"].pop(rel, None)
                _save_state(st)
        publish({"type": "files", "paths": [rel], "by": member, "deleted": True})
    except Exception:
        pass


# ------------------------------------------------------------------ 한 번 맞추기
def _git_running() -> bool:
    since = _git_busy["since"]
    if since and time.time() - since > GIT_BUSY_MAX:
        _git_busy["since"] = 0.0
        return False
    return bool(since)


def sync_once(member: str | None = None, force: bool = False) -> dict:
    """내 폴더 ↔ DB를 한 번 맞춘다. 반환: 이번에 받은 경로·올린 경로.
    git 작업 중에는 건너뛴다 (force=True는 prepare_git·after_git 안에서만)."""
    if not enabled():
        _status.update(enabled=False)
        return {"down": [], "up": []}
    if _git_running() and not force:
        return {"down": [], "up": [], "git_busy": True}
    _status["enabled"] = True
    member = member or _member_hint["name"]
    down, up = [], []
    with _lock:
        ensure_schema()
        st = _load_state()
        files = st["files"]
        with _conn() as c:
            # 1) 다른 사람이 바꾼 것 받기
            rows = c.execute("""SELECT path, sha, content, deleted, rev, updated_by FROM console.files
                                WHERE rev > %s ORDER BY rev""", (st["last_rev"],)).fetchall()
            for r in rows:
                rel, ab = r["path"], os.path.join(config.ROOT, r["path"])
                known = files.get(rel)
                cur = _read_local(ab)
                cur_sha = _sha(cur) if cur is not None else None
                if r["deleted"]:
                    if cur is not None and known and cur_sha == known["sha"]:
                        os.remove(ab)
                        down.append(rel)
                    files.pop(rel, None)
                    continue
                if cur_sha == r["sha"]:
                    files[rel] = {"sha": r["sha"], "rev": r["rev"]}
                    continue
                locally_changed = cur is not None and (known is None or cur_sha != known["sha"])
                if locally_changed and not _is_old_version(c, rel, cur_sha):
                    _save_conflict(rel, cur, r["updated_by"])      # 내 쪽이 늦었다: 내 내용은 따로 남김
                _write_local(rel, bytes(r["content"]))
                files[rel] = {"sha": r["sha"], "rev": r["rev"]}
                down.append(rel)
            if rows:
                st["last_rev"] = max(st["last_rev"], max(r["rev"] for r in rows))
            # 2) 내 폴더에서 바뀐 것 올리기 (편집툴 저장 · AI 편집 · 새 파일)
            local = _walk()
            for rel, ab in local.items():
                data = _read_local(ab)
                if data is None:
                    continue
                sha = _sha(data)
                known = files.get(rel)
                if known and known["sha"] == sha:
                    continue
                if known and _is_old_version(c, rel, sha):
                    # git pull·브랜치 이동으로 예전 내용이 된 것 → DB 최신본으로 되돌림
                    row = c.execute("SELECT content, sha, rev FROM console.files WHERE path=%s AND NOT deleted", (rel,)).fetchone()
                    if row:
                        _write_local(rel, bytes(row["content"]))
                        files[rel] = {"sha": row["sha"], "rev": row["rev"]}
                        _status["reverted"] += 1
                        down.append(rel)
                    continue
                db = c.execute("SELECT sha, rev, deleted FROM console.files WHERE path=%s", (rel,)).fetchone()
                if db and not db["deleted"] and db["sha"] == sha:          # 다른 사람이 똑같이 만든 경우
                    files[rel] = {"sha": sha, "rev": db["rev"]}
                    continue
                if not known and db and not db["deleted"]:
                    # 처음 맞추는 노트북: DB가 원본 → 내 파일이 DB 이력에 있으면(예전 git 사본) 그냥 받고, 없으면 충돌로 남긴다
                    if not _is_old_version(c, rel, sha):
                        _save_conflict(rel, data, None)
                    row = c.execute("SELECT content FROM console.files WHERE path=%s", (rel,)).fetchone()
                    _write_local(rel, bytes(row["content"]))
                    files[rel] = {"sha": db["sha"], "rev": db["rev"]}
                    down.append(rel)
                    continue
                base = (known or {}).get("rev") if db and not db["deleted"] else None
                if db and db["deleted"]:
                    base = db["rev"]
                    new_rev = c.execute("""UPDATE console.files SET sha=%s, content=%s, deleted=false,
                                           rev=nextval('console.file_rev_seq'), updated_by=%s, updated_at=now()
                                           WHERE path=%s AND rev=%s RETURNING rev""", (sha, data, member, rel, base)).fetchone()
                    new_rev = new_rev and new_rev["rev"]
                else:
                    new_rev = _upload(c, rel, data, base, member)
                if new_rev is None:
                    continue      # 그 사이 누가 먼저 올렸다 → 다음 주기의 '받기'에서 정리됨
                files[rel] = {"sha": sha, "rev": new_rev}
                up.append(rel)
            # 3) 브랜치 이동으로 사라진 공유 파일은 다시 받는다 (지우기는 편집툴 버튼으로만)
            for rel, known in list(files.items()):
                if rel in local or not is_live(rel):
                    continue
                row = c.execute("SELECT content, sha, rev, deleted FROM console.files WHERE path=%s", (rel,)).fetchone()
                if row and not row["deleted"]:
                    _write_local(rel, bytes(row["content"]))
                    files[rel] = {"sha": row["sha"], "rev": row["rev"]}
                    down.append(rel)
        _save_state(st)
    _status.update(ok=True, error="", last_sync=time.strftime("%H:%M:%S"), last_rev=st["last_rev"])
    _status["uploaded"] += len(up)
    _status["downloaded"] += len(down)
    return {"down": down, "up": up}


def _is_old_version(c, rel: str, sha: str | None) -> bool:
    if not sha:
        return False
    row = c.execute("SELECT 1 FROM console.file_revs WHERE path=%s AND sha=%s LIMIT 1", (rel, sha)).fetchone()
    if not row:
        return False
    latest = c.execute("SELECT sha FROM console.files WHERE path=%s", (rel,)).fetchone()
    return bool(latest) and latest["sha"] != sha


def _last_activity() -> str:
    """체크·담당·이력·일정 등 DB 상태가 바뀌었는지 한 줄로 본다."""
    try:
        r = store.q("""SELECT (SELECT COALESCE(max(activity_id),0) FROM console.activity) AS a,
                              (SELECT COALESCE(max(updated_at)::text,'') FROM console.item_state) AS s,
                              (SELECT COALESCE(max(updated_at)::text,'') FROM console.kv) AS k,
                              (SELECT count(*) FROM console.items_extra) AS e""")
        return "|".join(str(v) for v in r[0].values())
    except Exception:
        return ""


def _after_download(paths: list[str]) -> None:
    """팀원이 바꾼 project.json이 들어오면 내 폴더에 없는 화면 뼈대 파일을 만든다 (있는 파일은 그대로)."""
    if "project.json" in paths:
        try:
            from . import files
            files.sync_screens(config.load_spec())
        except Exception:
            pass


# ------------------------------------------------------------------ 백그라운드 반복
def _loop() -> None:
    last_state = None
    while True:
        _wake.wait(INTERVAL)
        _wake.clear()
        if not enabled():
            _status.update(enabled=False)
            continue
        try:
            r = sync_once()
            if r["down"]:
                _after_download(r["down"])
                who = None
                try:
                    rows = store.q("SELECT updated_by FROM console.files WHERE path = ANY(%s) ORDER BY rev DESC LIMIT 1", (r["down"],))
                    who = rows[0]["updated_by"] if rows else None
                except Exception:
                    pass
                publish({"type": "files", "paths": r["down"], "by": who})
            if r["up"]:
                publish({"type": "saved", "paths": r["up"]})
            s = _last_activity()
            if last_state is not None and s != last_state:
                publish({"type": "state"})
            last_state = s
        except Exception as e:      # DB가 잠깐 끊겨도 편집툴은 계속 돈다
            _status.update(ok=False, error=store.mask(str(e)).splitlines()[0][:200] if str(e) else type(e).__name__)
            time.sleep(3)


def start() -> None:
    if _status["started"]:
        return
    _status["started"] = True
    threading.Thread(target=_loop, name="live-sync", daemon=True).start()


# ------------------------------------------------------------------ 스냅샷(main에 올릴 최신 공유본) 확인
def snapshot_diff(ref: str = "origin/main") -> dict:
    """DB 최신 공유본과 ref(기본 origin/main)의 파일이 다른 목록. 배포 전에 '스냅샷 올리기'가 필요한지 본다."""
    import subprocess
    if not enabled():
        return {"enabled": False, "differs": [], "missing": []}
    rows = store.q("SELECT path, content FROM console.files WHERE NOT deleted")
    try:
        out = subprocess.run(["git", "ls-tree", "-r", ref], cwd=config.ROOT, capture_output=True, text=True, timeout=10).stdout
    except Exception:
        out = ""
    tree = {}
    for line in out.splitlines():
        meta, _, path = line.partition("\t")
        parts = meta.split()
        if len(parts) == 3:
            tree[path] = parts[2]
    differs, missing = [], []
    for r in rows:
        data = bytes(r["content"])
        blob = hashlib.sha1(b"blob %d\0" % len(data) + data).hexdigest()
        if r["path"] not in tree:
            missing.append(r["path"])
        elif tree[r["path"]] != blob:
            differs.append(r["path"])
    return {"enabled": True, "ref": ref, "differs": differs, "missing": missing, "total": len(rows)}


# ------------------------------------------------------------------ git 버튼과 함께 쓰기
def prepare_git() -> list[str]:
    """pull·브랜치 이동 전에 부른다. 공유 파일은 DB에 다 올라가 있으니 내 폴더 사본을 git 상태로 돌려놓아
    git이 '로컬 변경이 덮어써진다'며 멈추지 않게 한다. git 작업이 끝나면 sync가 DB 최신본으로 다시 채운다."""
    if not enabled():
        return []
    from . import gitops
    with _lock:                                   # 돌고 있는 동기화가 끝난 뒤에 시작한다
        sync_once(force=True)                     # 못 올린 편집이 있으면 먼저 올린다 (실패하면 예외 → git 작업 중단)
        _git_busy["since"] = time.time()          # 여기부터 after_git까지 동기화를 멈춘다
    try:
        st = _load_state()
        log: list = []
        tracked, untracked = [], []
        for f in gitops.status()["files"]:
            p = f["path"]
            if not is_live(p) or f["kind"] == "지움":
                continue
            cur = _read_local(os.path.join(config.ROOT, p))
            known = st["files"].get(p)
            if cur is None or not known or _sha(cur) != known["sha"]:
                raise RuntimeError(f"{p}: 아직 공유 DB에 안 올라간 변경이 있어요. 잠시 뒤 다시 눌러 주세요")
            (untracked if f["kind"] == "새 파일" else tracked).append(p)
        if tracked:
            gitops.run(["checkout", "--", *tracked], log)
        for p in untracked:
            os.remove(os.path.join(config.ROOT, p))
        return tracked + untracked
    except BaseException:
        # git 작업을 시작하지 않고 멈춤 → 꺼낸 git 사본을 DB 최신본으로 되돌리고 동기화를 다시 연다
        after_git()
        raise


def restore_from_db() -> list[str]:
    """git 작업 뒤: 공유 파일을 모두 DB 최신본으로 덮어쓴다. git이 꺼내 놓은 내용은 절대 DB에 올리지 않는다.
    - DB에 있는 파일: 내 폴더 내용이 다르면 DB 내용으로 바꾼다 (main이 더 예전이어도 팀 최신본이 이긴다)
    - DB에서 지운 파일: git이 다시 꺼내 놓았으면 지운다 (지우기는 편집툴 버튼으로만)
    - DB에 없는 공유 파일(main에 새로 생긴 파일): 그대로 두면 다음 동기화가 올린다
    반환: 바꾼 경로"""
    changed = []
    with _lock:
        st = _load_state()
        files = st["files"]
        with _conn() as c:
            rows = c.execute("SELECT path, sha, content, deleted, rev FROM console.files").fetchall()
        for r in rows:
            rel = r["path"]
            if not is_live(rel):
                continue
            ab = os.path.join(config.ROOT, rel)
            cur = _read_local(ab)
            if r["deleted"]:
                if cur is not None:
                    os.remove(ab)
                    changed.append(rel)
                files.pop(rel, None)
                continue
            if cur is None or _sha(cur) != r["sha"]:
                _write_local(rel, bytes(r["content"]))
                changed.append(rel)
            files[rel] = {"sha": r["sha"], "rev": r["rev"]}
        if rows:
            st["last_rev"] = max(st["last_rev"], max(r["rev"] for r in rows))
        _save_state(st)
    _status["reverted"] += len(changed)
    return changed


def after_git() -> None:
    try:
        down = restore_from_db()
        r = sync_once(force=True)
        down += r["down"]
        if down:
            _after_download(down)
            publish({"type": "files", "paths": down, "by": None})
    except Exception:
        pass
    finally:
        _git_busy["since"] = 0.0
    kick()


def changed_for_snapshot() -> list[str]:
    """git 기준으로 바뀐 공유 파일 (스냅샷 커밋 대상)."""
    from . import gitops
    return [f["path"] for f in gitops.status()["files"] if is_live(f["path"]) and not f["blocked"]]
