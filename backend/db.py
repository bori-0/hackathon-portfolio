"""공유 PostgreSQL 접속. 주소는 .env의 DATABASE_URL에만 둔다 (코드·커밋에 쓰지 않기)."""
import os

import psycopg
from psycopg.rows import dict_row


def connect():
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise RuntimeError(".env에 DATABASE_URL이 없어요")
    # prepare_threshold=None: Supabase·Neon 풀러(트랜잭션 모드)에서도 동작
    return psycopg.connect(url, row_factory=dict_row, connect_timeout=6, prepare_threshold=None)


def fetch_all(sql: str, params=None) -> list[dict]:
    with connect() as c:
        return c.execute(sql, params).fetchall()
