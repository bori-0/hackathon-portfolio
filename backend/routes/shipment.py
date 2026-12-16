"""
POST /api/shipment/compare — 지금 출하 vs 더 키우기 손익 기준 비교 (F-03). 계산은 코드, 근거 없는 값은 needs_check=true
약속 id: shipment (project.json api). 담당 역할: backend
응답 모양 (칸 이름·자료형을 바꾸려면 먼저 팀에 알리기):
    options: list (필수)
    options[].choice: str (필수)
    options[].basis: str (필수)
    options[].amount: number
    options[].unit: str
    options[].needs_check: bool (필수)
    note: str
진짜로 만들면 mock(...)을 지우고 실제 값을 돌려준다.
"""
from fastapi import APIRouter, Body, Response  # noqa: F401

from ._mock import mock

router = APIRouter()


@router.post("/api/shipment/compare")
def shipment(payload: dict = Body(default={}), response: Response = None):
    return mock(response, {'options': [{'choice': '예시 choice', 'basis': '예시 basis', 'amount': 12.5, 'unit': '예시 unit', 'needs_check': True}, {'choice': '예시 choice', 'basis': '예시 basis', 'amount': 12.5, 'unit': '예시 unit', 'needs_check': True}], 'note': '예시 note'})
