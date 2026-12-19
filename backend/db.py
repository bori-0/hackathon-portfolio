"""공유 PostgreSQL 접속. 주소는 .env의 DATABASE_URL에만 둔다 (코드·커밋에 쓰지 않기).

접속 재사용 (연결 풀)
    클라우드 DB(Supabase 해외 지역)는 새로 접속할 때마다 TCP·TLS·인증 왕복으로 2초 가까이 든다.
    그래서 다 쓴 접속은 닫지 않고 모아 두었다가 다음 요청에 다시 빌려준다.
    쓰는 쪽은 예전과 같다:  with connect() as c: ...  (끝나면 커밋, 오류면 롤백)
    - 쉬는 접속은 최대 DB_POOL_IDLE개 (기본 4, Supabase 세션 풀러는 접속 수 제한이 있어 작게)
    - 한 요청이 접속 하나를 혼자 쓴다 (스레드끼리 같은 접속을 동시에 쓰지 않음)
    - 오래 쉬던 접속은 빌려주기 전에 SELECT 1로 살아 있는지 확인
    - 문제가 있던 접속(끊김·트랜잭션이 안 끝남)은 버린다
"""
import os
import threading
import time

import psycopg
from psycopg.rows import dict_row

POOL_IDLE = int(os.environ.get("DB_POOL_IDLE") or 4)
IDLE_CHECK = 30.0  # 이만큼 쉬던 접속은 빌려주기 전에 확인 (풀러가 쉬는 접속을 끊을 수 있음)
_pool: list = []   # [(conn, url, 반납 시각)]
_lock = threading.Lock()


def _url() -> str:
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise RuntimeError(".env에 DATABASE_URL이 없어요")
    return url


def _open(url: str) -> psycopg.Connection:
    # prepare_threshold=None: Supabase·Neon 풀러(트랜잭션 모드)에서도 동작
    return psycopg.connect(url, row_factory=dict_row, connect_timeout=6, prepare_threshold=None)


def _close(c) -> None:
    try:
        c.close()
    except Exception:
        pass


def _alive(c) -> bool:
    try:
        c.execute("SELECT 1")
        c.rollback()
        return True
    except Exception:
        return False


class _Lease:
    """with connect() as c: — 풀에서 접속을 빌리고, 끝나면 커밋(오류면 롤백)한 뒤 돌려준다."""

    def __enter__(self) -> psycopg.Connection:
        self.url = _url()
        while True:
            with _lock:
                item = _pool.pop() if _pool else None
            if item is None:
                break
            c, url, since = item
            if url != self.url or c.closed or c.broken or (time.time() - since > IDLE_CHECK and not _alive(c)):
                _close(c)
                continue
            self.c = c
            return c
        self.c = _open(self.url)
        return self.c

    def __exit__(self, et, ev, tb) -> bool:
        c = self.c
        try:
            if not c.closed:
                c.rollback() if et else c.commit()
        except Exception:
            _close(c)
            if et is None:
                raise  # 커밋 실패는 예전처럼 요청 오류로 알린다
            return False
        healthy = not (c.closed or c.broken or isinstance(ev, (psycopg.OperationalError, psycopg.InterfaceError)))
        if healthy:
            try:
                healthy = c.info.transaction_status == psycopg.pq.TransactionStatus.IDLE
            except Exception:
                healthy = False
        with _lock:
            keep = healthy and len(_pool) < POOL_IDLE and self.url == os.environ.get("DATABASE_URL")
            if keep:
                _pool.append((c, self.url, time.time()))
        if not keep:
            _close(c)
        return False


def connect() -> _Lease:
    return _Lease()


def fetch_all(sql: str, params=None) -> list[dict]:
    with connect() as c:
        return c.execute(sql, params).fetchall()
