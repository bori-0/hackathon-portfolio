"""
팀이 같이 보는 상태 — 공유 PostgreSQL의 console 스키마에 둔다.
(팀 서버 한 대 + 같은 DB라서, 누가 바꿔도 모두의 화면에 바로 보인다.)

  console.members      팀원: 이름, 역할, GitHub 아이디, 커밋 이름, 개인 설정
  console.item_state   체크리스트 항목의 담당자 · 사람 확인 상태 · 메모 · 세부 단계
  console.items_extra  화면에서 직접 추가한 체크리스트 항목
  console.activity     누가 무엇을 했는지 (이력)
  console.kv           화면 상태, 시연 체크 같은 작은 값
  console.decisions    결정 기록 (날짜, 내용, 이유)
  console.ai_runs      AI 시험 · 평가 실행 기록

서비스 데이터 표(public 등)에는 쓰지 않는다. DB 주소는 .env의 DATABASE_URL만 쓴다.
"""
from __future__ import annotations

import datetime as dt
import json
import re
import threading
import time

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from . import config

SCHEMA_SQL = """
CREATE SCHEMA IF NOT EXISTS console;
CREATE TABLE IF NOT EXISTS console.members (
    name        TEXT PRIMARY KEY,
    roles       TEXT[] NOT NULL DEFAULT '{}',
    github      TEXT NOT NULL DEFAULT '',
    avatar_url  TEXT NOT NULL DEFAULT '',
    git_names   TEXT[] NOT NULL DEFAULT '{}',
    prefs       JSONB NOT NULL DEFAULT '{}',
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS console.item_state (
    item_id     TEXT PRIMARY KEY,
    owner       TEXT,
    manual      TEXT,           -- done / partial / todo / NULL(자동 판단)
    note        TEXT NOT NULL DEFAULT '',
    steps       JSONB NOT NULL DEFAULT '{}',
    updated_by  TEXT,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE console.item_state ADD COLUMN IF NOT EXISTS skip_reason TEXT NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS console.items_extra (
    item_id     TEXT PRIMARY KEY,
    role        TEXT NOT NULL,
    stage       TEXT NOT NULL,
    title       TEXT NOT NULL,
    detail      TEXT NOT NULL DEFAULT '',
    created_by  TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS console.activity (
    activity_id BIGSERIAL PRIMARY KEY,
    at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    member      TEXT,
    kind        TEXT NOT NULL,
    text        TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS console.kv (
    key         TEXT PRIMARY KEY,
    value       JSONB NOT NULL,
    updated_by  TEXT,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS console.decisions (
    decision_id BIGSERIAL PRIMARY KEY,
    at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    member      TEXT,
    title       TEXT NOT NULL,
    body        TEXT NOT NULL DEFAULT '',
    reason      TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS console.presence (
    member      TEXT PRIMARY KEY,
    page        TEXT NOT NULL DEFAULT '',
    host        TEXT NOT NULL DEFAULT '',
    at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS console.ai_runs (
    run_id      BIGSERIAL PRIMARY KEY,
    at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    member      TEXT,
    kind        TEXT NOT NULL,      -- try / eval
    input       TEXT NOT NULL,
    output      TEXT NOT NULL,
    ok          BOOLEAN,
    ms          INTEGER,
    mock        BOOLEAN NOT NULL DEFAULT false
);
"""

_ready = threading.Event()
_init_lock = threading.Lock()
SECRET_RE = re.compile(r"(postgres(?:ql)?://\S+|\b\d{1,3}(?:\.\d{1,3}){3}\b|(?i:password|passwd|token|secret|api[_-]?key)\s*[=:]\s*\S+)")


class DBNotConfigured(RuntimeError):
    pass


# ------------------------------------------------------------------ 접속 재사용 (연결 풀)
# 클라우드 DB(Supabase 등)는 새로 접속할 때마다 TCP·TLS·인증으로 왕복이 여러 번 든다 (해외 지역이면 한 번에 1초 넘게).
# 그래서 다 쓴 접속은 닫지 않고 모아 두었다가 다음 요청에 다시 빌려준다.
#  - 쉬는 접속은 노트북당 최대 POOL_IDLE개 (Supabase 세션 풀러는 접속 수 제한이 있어 작게 둔다)
#  - 한 요청이 접속 하나를 혼자 쓴다 (스레드끼리 같은 접속을 동시에 쓰지 않음)
#  - 접속에 실패하면 FAIL_PAUSE초 동안은 다시 시도하지 않고 바로 실패 → 요청마다 6초씩 매달리지 않음
#  - .env의 DATABASE_URL이 바뀌면 예전 접속은 버린다
POOL_IDLE = 2
FAIL_PAUSE = 10.0
IDLE_CHECK = 60.0          # 이만큼 쉬던 접속은 빌려주기 전에 살아 있는지 SELECT 1로 확인
_pool: list = []           # [(conn, dsn, 반납 시각)]
_pool_lock = threading.Lock()
_fail = {"at": 0.0, "dsn": None, "msg": ""}


def _dsn() -> str:
    dsn = config.env("DATABASE_URL")
    if not dsn or any(x in dsn for x in ("계정", "비밀번호", "DB이름")):   # .env.example 자리표시자 그대로면 접속 시도도 안 함
        raise DBNotConfigured(".env에 DATABASE_URL이 없어요")
    return dsn


def _open(dsn: str, autocommit: bool) -> psycopg.Connection:
    if _fail["dsn"] == dsn and time.time() - _fail["at"] < FAIL_PAUSE:
        raise psycopg.OperationalError(f"{_fail['msg']} (방금 접속에 실패해서 {FAIL_PAUSE:.0f}초 동안 다시 시도하지 않아요)")
    try:
        # prepare_threshold=None: Supabase·Neon 풀러(트랜잭션 모드)는 준비된 문장을 못 쓴다
        c = psycopg.connect(dsn, autocommit=autocommit, connect_timeout=6, row_factory=dict_row, prepare_threshold=None)
    except Exception as e:
        _fail.update(at=time.time(), dsn=dsn, msg=(str(e).splitlines() or [type(e).__name__])[0][:200])
        raise
    _fail.update(at=0.0, dsn=None, msg="")
    return c


def _close_quietly(c) -> None:
    try:
        c.close()
    except Exception:
        pass


class _Lease:
    """with connect() as c: — 풀에서 접속을 빌리고, 끝나면 돌려준다 (문제가 있던 접속은 버림)."""

    def __init__(self, autocommit: bool):
        self.autocommit = autocommit
        self.c = None
        self.dsn = ""
        self.reused = False

    def __enter__(self) -> psycopg.Connection:
        self.dsn = _dsn()
        if not self.autocommit:          # 트랜잭션용(읽기 전용 SQL 등)은 따로 열고 끝나면 닫는다
            self.c = _open(self.dsn, False)
            return self.c
        while True:
            with _pool_lock:
                item = _pool.pop() if _pool else None
            if item is None:
                break
            c, dsn, since = item
            if dsn != self.dsn or c.closed or c.broken:
                _close_quietly(c)
                continue
            if time.time() - since > IDLE_CHECK:
                try:
                    c.execute("SELECT 1")
                except Exception:
                    _close_quietly(c)
                    continue
            self.c, self.reused = c, True
            return c
        self.c = _open(self.dsn, True)
        return self.c

    def __exit__(self, et, ev, tb) -> bool:
        c = self.c
        if c is None:
            return False
        if not self.autocommit:
            try:
                if not c.closed:
                    c.rollback() if et else c.commit()
            finally:
                _close_quietly(c)
            return False
        bad = c.closed or c.broken or isinstance(ev, (psycopg.OperationalError, psycopg.InterfaceError))
        if not bad:
            try:
                bad = c.info.transaction_status != psycopg.pq.TransactionStatus.IDLE
            except Exception:
                bad = True
        with _pool_lock:
            keep = not bad and len(_pool) < POOL_IDLE and self.dsn == config.env("DATABASE_URL")
            if keep:
                _pool.append((c, self.dsn, time.time()))
        if not keep:
            _close_quietly(c)
        return False


def connect(autocommit: bool = True) -> _Lease:
    return _Lease(autocommit)


def pool_reset() -> None:
    """DB 주소를 바꿨을 때 등: 모아 둔 접속을 모두 닫고 실패 기록도 지운다."""
    with _pool_lock:
        items = list(_pool)
        _pool.clear()
    for c, _, _ in items:
        _close_quietly(c)
    _fail.update(at=0.0, dsn=None, msg="")


def ensure() -> None:
    if _ready.is_set():
        return
    with _init_lock:
        if _ready.is_set():
            return
        with connect() as c:
            # 노트북 여러 대가 동시에 처음 켜면 CREATE ... IF NOT EXISTS끼리 부딪힐 수 있다 → 잠깐 뒤 한 번 더
            for attempt in range(3):
                try:
                    c.execute(SCHEMA_SQL)
                    break
                except (psycopg.errors.UniqueViolation, psycopg.errors.DuplicateObject):
                    if attempt == 2:
                        raise
                    import time as _t
                    _t.sleep(0.5 + attempt)
            # project.json 팀원 명단을 처음 한 번 넣는다 (이미 있으면 그대로)
            for m in config.load_spec().get("members", []):
                c.execute(
                    "INSERT INTO console.members(name, roles, github) VALUES (%s,%s,%s) ON CONFLICT (name) DO NOTHING",
                    (m["name"], m.get("roles", []), m.get("github", "")),
                )
        _ready.set()


def mask(text: str) -> str:
    """이력·화면에 비밀번호, DB 주소, IP가 새지 않게 가린다."""
    return SECRET_RE.sub("•••", text or "")


def q(sql: str, params=None) -> list[dict]:
    ensure()
    for attempt in (1, 2):
        lease = connect()
        try:
            with lease as c:
                cur = c.execute(sql, params)
                return cur.fetchall() if cur.description else []
        except (psycopg.OperationalError, psycopg.InterfaceError):
            # 오래 쉬다 끊긴 접속을 빌렸던 경우만 새 접속으로 한 번 더
            if attempt == 2 or not lease.reused:
                raise
    return []


def log(member: str | None, kind: str, text: str) -> None:
    """이력은 있으면 좋은 것: DB가 없거나 꺼져 있어도 원래 작업(파일 저장 등)은 성공시킨다."""
    try:
        q("INSERT INTO console.activity(member, kind, text) VALUES (%s,%s,%s)", (member, kind, mask(text)[:500]))
    except Exception:
        pass


# ---- 팀원 ----
def members() -> list[dict]:
    return q("SELECT name, roles, github, avatar_url, git_names, prefs FROM console.members ORDER BY name")


def upsert_member(name: str, **fields) -> None:
    cols = {k: v for k, v in fields.items() if k in {"roles", "github", "avatar_url", "git_names", "prefs"} and v is not None}
    if "prefs" in cols:
        cols["prefs"] = Jsonb(cols["prefs"])
    q("INSERT INTO console.members(name) VALUES (%s) ON CONFLICT (name) DO NOTHING", (name,))
    for k, v in cols.items():
        q(f"UPDATE console.members SET {k}=%s, updated_at=now() WHERE name=%s", (v, name))


def delete_member(name: str) -> None:
    q("DELETE FROM console.members WHERE name=%s", (name,))


# ---- 체크리스트 상태 ----
def item_states() -> dict[str, dict]:
    return {r["item_id"]: r for r in q("SELECT * FROM console.item_state")}


def set_item(item_id: str, member: str | None, **fields) -> None:
    q("INSERT INTO console.item_state(item_id) VALUES (%s) ON CONFLICT DO NOTHING", (item_id,))
    for k in ("owner", "manual", "note", "skip_reason"):
        if k in fields:
            q(f"UPDATE console.item_state SET {k}=%s, updated_by=%s, updated_at=now() WHERE item_id=%s",
              (fields[k], member, item_id))
    if "step" in fields:
        idx, done = fields["step"]
        q("UPDATE console.item_state SET steps = steps || %s, updated_by=%s, updated_at=now() WHERE item_id=%s",
          (Jsonb({str(idx): bool(done)}), member, item_id))


def extra_items() -> list[dict]:
    return q("SELECT * FROM console.items_extra ORDER BY created_at")


def add_extra(item_id: str, role: str, stage: str, title: str, detail: str, member: str | None) -> None:
    q("INSERT INTO console.items_extra(item_id, role, stage, title, detail, created_by) VALUES (%s,%s,%s,%s,%s,%s)",
      (item_id, role, stage, title, detail, member))


def delete_extra(item_id: str) -> None:
    q("DELETE FROM console.items_extra WHERE item_id=%s", (item_id,))
    q("DELETE FROM console.item_state WHERE item_id=%s", (item_id,))


# ---- 이력 · kv · 결정 ----
def activity(limit: int = 40, member: str | None = None) -> list[dict]:
    if member:
        return q("SELECT * FROM console.activity WHERE member=%s ORDER BY at DESC LIMIT %s", (member, limit))
    return q("SELECT * FROM console.activity ORDER BY at DESC LIMIT %s", (limit,))


def kv_get(key: str, default=None):
    rows = q("SELECT value FROM console.kv WHERE key=%s", (key,))
    return rows[0]["value"] if rows else default


def kv_set(key: str, value, member: str | None) -> None:
    q("""INSERT INTO console.kv(key, value, updated_by) VALUES (%s,%s,%s)
         ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_by=EXCLUDED.updated_by, updated_at=now()""",
      (key, Jsonb(value), member))


def decisions() -> list[dict]:
    return q("SELECT * FROM console.decisions ORDER BY at DESC")


def add_decision(member, title, body, reason) -> None:
    q("INSERT INTO console.decisions(member, title, body, reason) VALUES (%s,%s,%s,%s)", (member, title, body, reason))


def delete_decision(decision_id: int) -> None:
    q("DELETE FROM console.decisions WHERE decision_id=%s", (decision_id,))


def add_ai_run(member, kind, inp, out, ok, ms, mock) -> None:
    q("INSERT INTO console.ai_runs(member, kind, input, output, ok, ms, mock) VALUES (%s,%s,%s,%s,%s,%s,%s)",
      (member, kind, inp[:4000], out[:8000], ok, ms, mock))


def ai_runs(limit: int = 30) -> list[dict]:
    return q("SELECT * FROM console.ai_runs ORDER BY at DESC LIMIT %s", (limit,))


def ping(member: str, page: str, host: str) -> list[dict]:
    """지금 접속 중 표시 (캔바·피그마의 실시간 접속처럼). 20초마다 화면이 부른다. 60초 안에 온 사람만 '접속 중'."""
    q("""INSERT INTO console.presence(member, page, host, at) VALUES (%s,%s,%s,now())
         ON CONFLICT (member) DO UPDATE SET page=EXCLUDED.page, host=EXCLUDED.host, at=now()""", (member, page[:60], host[:40]))
    return q("SELECT member, page, host, at FROM console.presence WHERE at > now() - interval '60 seconds' ORDER BY member")


def to_jsonable(o):
    if isinstance(o, (dt.datetime, dt.date)):
        return o.isoformat()
    if isinstance(o, dict):
        return {k: to_jsonable(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [to_jsonable(v) for v in o]
    return o


def dumps(o) -> str:
    return json.dumps(to_jsonable(o), ensure_ascii=False)
