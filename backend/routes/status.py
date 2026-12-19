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
수온은 국립해양조사원 조위관측소 값을 1시간마다 받아 쌓은 것 (backend/water.py).
"""
import datetime as dt

from fastapi import APIRouter, HTTPException, Response  # noqa: F401

from .. import water
from ._mock import mock

router = APIRouter()

water.start_background()


@router.get("/api/status")
def status(farm_id: str | None = None, date: str | None = None, response: Response = None):
    # date(선택, YYYY-MM-DD): 그날 기준 수온·단계 — 지난여름 특보 재현 시연용. 없으면 지금 값 (응답 모양은 같음)
    day = None
    if date:
        try:
            day = dt.date.fromisoformat(date)
        except ValueError:
            raise HTTPException(400, "date는 YYYY-MM-DD 모양이어야 해요") from None
        if day > dt.datetime.now(water.KST).date():
            raise HTTPException(400, "미래 날짜의 수온은 없어요")
    water.collect_if_stale()
    try:
        cur = water.current_on(farm_id, day) if day else water.current(farm_id)
    except Exception:  # noqa: BLE001 — DB 오류 내용(주소 등)을 화면에 내보내지 않는다
        raise HTTPException(503, "수온을 불러오지 못했어요 (확인 필요)") from None
    if not cur:  # 키가 없거나 아직 한 번도 못 받음 → 지어내지 않고 '확인 필요' (X-Mock: 화면·검사가 가짜로 봄)
        return mock(response, {"region": "제주 연안", "water_temp": 0.0, "alert_level": "확인 필요", "alert_since": None,
                               "source": "수온을 아직 받지 못했어요 (확인 필요)", "checked_at": water.now_iso()})
    return cur
