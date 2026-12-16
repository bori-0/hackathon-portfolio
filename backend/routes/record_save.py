"""
POST /api/records — 사용자가 확인·수정한 기록 저장 (모든 칸 수정 가능)
약속 id: record_save (project.json api). 담당 역할: backend
응답 모양 (칸 이름·자료형을 바꾸려면 먼저 팀에 알리기):
    record_id: int (필수)
    saved: bool (필수)
진짜로 만들면 mock(...)을 지우고 실제 값을 돌려준다.
"""
from fastapi import APIRouter, Body, Response  # noqa: F401

from ._mock import mock

router = APIRouter()


@router.post("/api/records")
def record_save(payload: dict = Body(default={}), response: Response = None):
    return mock(response, {'record_id': 3, 'saved': True})
