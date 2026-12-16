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
진짜로 만들면 mock(...)을 지우고 실제 값을 돌려준다.
"""
from fastapi import APIRouter, Body, Response  # noqa: F401

from ._mock import mock

router = APIRouter()


@router.get("/api/records")
def records(farm_id: str | None = None, response: Response = None):
    return mock(response, {'records': [{'record_id': 3, 'record_date': '2026-12-20', 'kind': '예시 kind', 'fish_count': 3, 'content': '예시 content'}, {'record_id': 3, 'record_date': '2026-12-20', 'kind': '예시 kind', 'fish_count': 3, 'content': '예시 content'}]})
