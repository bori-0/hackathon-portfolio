"""
POST /api/tasks/check — 할 일 완료 체크 저장 (날짜별, F-02)
약속 id: task_check (project.json api). 담당 역할: backend
응답 모양 (칸 이름·자료형을 바꾸려면 먼저 팀에 알리기):
    ok: bool (필수)
    done_count: int (필수)
    total: int (필수)
진짜로 만들면 mock(...)을 지우고 실제 값을 돌려준다.
"""
from fastapi import APIRouter, Body, Response  # noqa: F401

from ._mock import mock

router = APIRouter()


@router.post("/api/tasks/check")
def task_check(payload: dict = Body(default={}), response: Response = None):
    return mock(response, {'ok': True, 'done_count': 3, 'total': 3})
