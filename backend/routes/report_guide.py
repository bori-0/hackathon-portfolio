"""
GET /api/report-guide — 신고처별 남은 기한과 서류 (F-05). 기한 계산은 코드, 근거 미확인 규칙은 needs_check=true
약속 id: report_guide (project.json api). 담당 역할: backend
응답 모양 (칸 이름·자료형을 바꾸려면 먼저 팀에 알리기):
    steps: list (필수)
    steps[].office: str (필수)
    steps[].deadline: str (필수)
    steps[].days_left: int
    steps[].docs: list[str] (필수)
    steps[].source: str
    steps[].needs_check: bool (필수)
진짜로 만들면 mock(...)을 지우고 실제 값을 돌려준다.
"""
from fastapi import APIRouter, Body, Response  # noqa: F401

from ._mock import mock

router = APIRouter()


@router.get("/api/report-guide")
def report_guide(farm_id: str | None = None, end_date: str | None = None, response: Response = None):
    return mock(response, {'steps': [{'office': '예시 office', 'deadline': '예시 deadline', 'days_left': 3, 'docs': ['예시 docs', '예시 docs'], 'source': '예시 source', 'needs_check': True}, {'office': '예시 office', 'deadline': '예시 deadline', 'days_left': 3, 'docs': ['예시 docs', '예시 docs'], 'source': '예시 source', 'needs_check': True}]})
