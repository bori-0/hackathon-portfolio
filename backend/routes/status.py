"""
GET /api/status — 해역의 현재 수온과 특보 단계 (F-01). 단계 판정은 코드가 한다
약속 id: status (project.json api). 담당 역할: backend
응답 모양 (칸 이름·자료형을 바꾸려면 먼저 팀에 알리기):
    region: str (필수)
    water_temp: number (필수)
    alert_level: str (필수)
    alert_since: date
    source: str (필수)
    checked_at: datetime (필수)
진짜로 만들면 mock(...)을 지우고 실제 값을 돌려준다.
"""
from fastapi import APIRouter, Body, Response  # noqa: F401

from ._mock import mock

router = APIRouter()


@router.get("/api/status")
def status(farm_id: str | None = None, response: Response = None):
    return mock(response, {'region': '예시 region', 'water_temp': 12.5, 'alert_level': '예시 alert_level', 'alert_since': '2026-12-20', 'source': '예시 source', 'checked_at': '2026-12-20T10:00:00+09:00'})
