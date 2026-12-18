"""
관리자(기관·운영진) 전용 수온 API — 어민 앱에서 부르지 않는다.
    GET /api/admin/water                          관측소 전체 최근 수온·특보 단계
    GET /api/admin/water/history?station_code=&days=30   관측소 날짜별 하루 최고 수온·단계
접근 (시안 단계): .env의 ADMIN_PIN이 비어 있으면 PIN 없이 열림. 넣으면 머리글 X-Admin-Pin이 같아야 함
  → 지금은 공개 관측값(수온)만 내보내서 PIN 없이 둔다. 어가 기록 통계 API를 붙이기 전에 반드시 ADMIN_PIN 켜기
연결 약속: project.json api에 아직 없음 (기획에 추가 요청) — docs/admin-dashboard.md
"""
import hmac
import os

from fastapi import APIRouter, Header, HTTPException

from .. import water

router = APIRouter()

SOURCE = "국립해양조사원 조위관측소 (1시간마다 수집) · 특보 단계는 하루 최고 수온으로 앱이 계산 (실제 발령과 다를 수 있음)"


def _check_pin(pin: str | None):
    want = os.environ.get("ADMIN_PIN", "")
    if not want:  # 시안 단계: PIN 없이 열림
        return
    if not pin or not hmac.compare_digest(pin.encode(), want.encode()):
        raise HTTPException(401, "관리자 PIN이 맞지 않아요")


@router.get("/api/admin/water")
def admin_water(x_admin_pin: str | None = Header(default=None)):
    _check_pin(x_admin_pin)
    water.collect_if_stale()
    try:
        stations = water.all_stations()
    except Exception:  # noqa: BLE001 — DB 오류 내용(주소 등)을 내보내지 않는다
        raise HTTPException(503, "수온을 불러오지 못했어요 (확인 필요)") from None
    times = [s["checked_at"] for s in stations if s["checked_at"]]
    return {"stations": stations, "source": SOURCE, "checked_at": max(times) if times else None}


@router.get("/api/admin/water/history")
def admin_water_history(station_code: str, days: int = 30, x_admin_pin: str | None = Header(default=None)):
    _check_pin(x_admin_pin)
    if station_code not in water.STATIONS:
        raise HTTPException(404, "없는 관측소 코드예요")
    days = max(1, min(days, 365))
    try:
        rows = water.history(station_code, days)
    except Exception:  # noqa: BLE001
        raise HTTPException(503, "수온을 불러오지 못했어요 (확인 필요)") from None
    return {"station_code": station_code, "station_name": water.STATIONS[station_code], "days": rows, "source": SOURCE}
