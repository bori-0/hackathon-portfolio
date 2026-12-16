"""
GET /api/tasks — 특보 단계별 오늘 할 일과 근거, 완료 여부 (F-02). AI 정리가 실패하면 task_templates 기본 목록
약속 id: tasks (project.json api). 담당 역할: backend
응답 모양 (칸 이름·자료형을 바꾸려면 먼저 팀에 알리기):
    date: date (필수)
    alert_level: str (필수)
    tasks: list (필수)
    tasks[].task_id: int (필수)
    tasks[].title: str (필수)
    tasks[].reason: str
    tasks[].source: str (필수)
    tasks[].done: bool (필수)
    done_count: int (필수)
    total: int (필수)
진짜로 만들면 mock(...)을 지우고 실제 값을 돌려준다.
"""
from fastapi import APIRouter, Body, Response  # noqa: F401

from ._mock import mock

router = APIRouter()


@router.get("/api/tasks")
def tasks(farm_id: str | None = None, date: str | None = None, response: Response = None):
    return mock(response, {'date': '2026-12-20', 'alert_level': '예시 alert_level', 'tasks': [{'task_id': 3, 'title': '예시 title', 'reason': '예시 reason', 'source': '예시 source', 'done': True}, {'task_id': 3, 'title': '예시 title', 'reason': '예시 reason', 'source': '예시 source', 'done': True}], 'done_count': 3, 'total': 3})
