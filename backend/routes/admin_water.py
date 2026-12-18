"""
관리자(기관·운영진) 전용 수온 API — 어민 앱에서 부르지 않는다.
    GET /api/admin/water                          관측소 전체 최근 수온·특보 단계
    GET /api/admin/water/history?station_code=&days=30   관측소 날짜별 하루 최고 수온·단계
    GET /api/admin/water/export?kind=stations|daily|hourly&station_code=all&days=30&format=csv|json
        기관이 따로 쓰도록 내려받기 (CSV는 엑셀에서 한글이 깨지지 않게 UTF-8 BOM)
접근 (시안 단계): .env의 ADMIN_PIN이 비어 있으면 PIN 없이 열림. 넣으면 머리글 X-Admin-Pin이 같아야 함
  → 지금은 공개 관측값(수온)만 내보내서 PIN 없이 둔다. 어가 기록 통계 API를 붙이기 전에 반드시 ADMIN_PIN 켜기
연결 약속: project.json api에 아직 없음 (기획에 추가 요청) — docs/admin-dashboard.md
"""
import csv
import datetime as dt
import hmac
import io
import os

from fastapi import APIRouter, Header, HTTPException
from fastapi.responses import JSONResponse, Response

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


# ---------- 내보내기 ----------
SMALL_GROUP = 3  # 관할 어가가 이보다 적으면 수를 숨김 (A-08 작은 집단 숨기기)
EXPORT_MAX_DAYS = {"daily": 365, "hourly": 31}
COLUMNS = {  # (JSON 키, CSV 머리글)
    "stations": [("station_code", "관측소코드"), ("station_name", "관측소"), ("lat", "위도"), ("lon", "경도"),
                 ("water_temp", "최근수온(℃)"), ("alert_level", "특보단계(앱 계산)"), ("alert_since", "단계시작일"),
                 ("checked_at", "관측시각(KST)"), ("farm_count", "관할어가수"), ("source", "출처")],
    "daily": [("station_code", "관측소코드"), ("station_name", "관측소"), ("date", "날짜"),
              ("water_temp", "하루최고수온(℃)"), ("alert_level", "특보단계(앱 계산)"), ("source", "출처")],
    "hourly": [("station_code", "관측소코드"), ("station_name", "관측소"), ("observed_at", "관측시각(KST)"),
               ("water_temp", "수온(℃)"), ("salinity", "염분(psu)"), ("source", "출처")],
}
RAW_SOURCE = "국립해양조사원 조위관측소 1시간 관측값 (받은 그대로)"


def _farm_count(n):
    return n if n is None or n == 0 or n >= SMALL_GROUP else f"{SMALL_GROUP} 미만"


def _export_rows(kind: str, codes: list[str], days: int) -> list[dict]:
    if kind == "stations":
        return [{**s, "farm_count": _farm_count(s["farm_count"]), "source": SOURCE}
                for s in water.all_stations() if s["station_code"] in codes]
    out = []
    for code in codes:
        base = {"station_code": code, "station_name": water.STATIONS[code]}
        if kind == "daily":
            out += [{**base, **r, "source": SOURCE} for r in water.history(code, days)]
        else:
            out += [{**base, **r, "source": RAW_SOURCE} for r in water.hourly(code, days)]
    return out


@router.get("/api/admin/water/export")
def admin_water_export(kind: str = "daily", station_code: str = "all", days: int = 30, format: str = "csv",
                       x_admin_pin: str | None = Header(default=None)):
    _check_pin(x_admin_pin)
    if kind not in COLUMNS:
        raise HTTPException(400, "kind는 stations · daily · hourly 중 하나예요")
    if format not in ("csv", "json"):
        raise HTTPException(400, "format은 csv · json 중 하나예요")
    if station_code == "all":
        codes = list(water.STATIONS)
    elif station_code in water.STATIONS:
        codes = [station_code]
    else:
        raise HTTPException(404, "없는 관측소 코드예요")
    days = max(1, min(days, EXPORT_MAX_DAYS.get(kind, 1)))
    try:
        rows = _export_rows(kind, codes, days)
    except Exception:  # noqa: BLE001 — DB 오류 내용(주소 등)을 내보내지 않는다
        raise HTTPException(503, "수온을 불러오지 못했어요 (확인 필요)") from None

    stamp = dt.datetime.now(water.KST).strftime("%Y%m%d")
    name = f"gwangeohae_water_{kind}_{station_code}_{stamp}"
    cols = COLUMNS[kind]
    if format == "json":
        body = {"kind": kind, "station_code": station_code, "days": None if kind == "stations" else days,
                "exported_at": water.now_iso(), "columns": dict(cols), "rows": [{k: r.get(k) for k, _ in cols} for r in rows]}
        return JSONResponse(body, headers={"Content-Disposition": f'attachment; filename="{name}.json"'})
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow([h for _, h in cols])
    for r in rows:
        w.writerow(["" if r.get(k) is None else r.get(k) for k, _ in cols])
    return Response("\ufeff" + buf.getvalue(), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": f'attachment; filename="{name}.csv"'})
