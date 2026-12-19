"""
GET /api/records — 날짜별 할 일·폐사 기록 목록
약속 id: records (project.json api). 담당 역할: backend
응답 모양 (칸 이름·자료형을 바꾸려면 먼저 팀에 알리기):
    records: list (필수)
    records[].record_id: int (필수)
    records[].record_date: date (필수)
    records[].kind: str (필수)
    records[].fish_count: int
    records[].content: str (필수)

흐름 (F-04 말로 기록 → S-04 기록 목록)
    1. farm_id(양식장 번호)를 확인한다. 없거나 숫자가 아니면 400, 없는 양식장이면 404
    2. farm_records(어가가 확인 후 저장한 기록, POST /api/records가 넣는 표)를 최근 날짜부터 읽는다
       같은 날은 나중에 저장한 기록이 위로
    3. 마릿수를 모르는 기록은 fish_count를 보내지 않는다 (지어내지 않음, 화면은 비워 둔다)
    말한 원래 문장(raw_text)은 목록에 내보내지 않는다 (약속에 없는 칸, 개인정보가 섞일 수 있음)
"""
from fastapi import APIRouter, Body, HTTPException, Response  # noqa: F401

from ..db import connect

router = APIRouter()


@router.get("/api/records")
def records(farm_id: str | None = None, response: Response = None):
    if farm_id is None or not farm_id.isdigit():
        raise HTTPException(400, "farm_id(양식장 번호)가 필요해요")

    with connect() as c:
        if not c.execute("SELECT 1 FROM farms WHERE farm_id = %s", (int(farm_id),)).fetchone():
            raise HTTPException(404, "양식장을 찾을 수 없어요")
        rows = c.execute(
            """SELECT record_id, record_date, kind, fish_count, content FROM farm_records
               WHERE farm_id = %s ORDER BY record_date DESC, record_id DESC""",
            (int(farm_id),),
        ).fetchall()

    out = []
    for r in rows:
        item = {"record_id": r["record_id"], "record_date": r["record_date"].isoformat(),
                "kind": r["kind"], "content": r["content"]}
        if r["fish_count"] is not None:
            item["fish_count"] = r["fish_count"]
        out.append(item)
    return {"records": out}
