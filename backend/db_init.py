"""db/schema/*.sql을 차례로 실행해서 표를 만든다 (CREATE TABLE IF NOT EXISTS라 여러 번 돌려도 안전).
    python -m backend.db_init
"""
import glob
import os

from dotenv import load_dotenv

load_dotenv()
from .db import connect  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

if __name__ == "__main__":
    files = sorted(glob.glob(os.path.join(ROOT, "db", "schema", "*.sql")) + glob.glob(os.path.join(ROOT, "data", "schema", "*.sql")))
    with connect() as c:
        for f in files:
            with open(f, encoding="utf-8") as fh:
                c.execute(fh.read())
            print("실행:", os.path.relpath(f, ROOT))
    print(f"끝 ({len(files)}개 파일)")
