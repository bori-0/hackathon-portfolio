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

흐름
    1. farms 표에서 양식장의 해역(region)을 찾는다
    2. water_status 표에서 그 해역의 최근 수온을 날짜별로 읽는다 (하루 여러 줄이면 마지막 줄)
    3. 단계는 표에 적힌 alert_level을 믿지 않고 수온으로 코드가 다시 판정한다
       예비특보 25℃ 이상 · 주의보 28℃ 이상 · 경보 28℃ 이상이 3일 연속
    4. alert_since = 오늘과 같은 단계가 끊김 없이 이어진 첫 날
"""
from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Body, HTTPException, Response  # noqa: F401

from ..db import connect

router = APIRouter()

KST = timezone(timedelta(hours=9))

# 단계 기준 (CLAUDE.md 0장 · F-01)
PRE_ALERT_TEMP = 25.0   # 예비특보
WARNING_TEMP = 28.0     # 주의보
ALERT_DAYS = 3          # 28℃ 이상이 이만큼 연속되면 경보
LOOKBACK_DAYS = 30      # 판정에 쓰는 최근 기간


def judge_levels(days: list[tuple[date, float]]) -> list[str]:
    """날짜 오름차순 (날짜, 수온) 목록 → 날짜마다의 특보 단계.
    날짜가 하루라도 비면 '연속 일수'는 다시 센다."""
    levels: list[str] = []
    streak = 0  # 28℃ 이상 연속 일수
    prev_day = None
    for d, temp in days:
        if temp >= WARNING_TEMP:
            streak = streak + 1 if prev_day is not None and d - prev_day == timedelta(days=1) and streak > 0 else 1
        else:
            streak = 0
        prev_day = d

        if streak >= ALERT_DAYS:
            levels.append("경보")
        elif streak >= 1:
            levels.append("주의보")
        elif temp >= PRE_ALERT_TEMP:
            levels.append("예비특보")
        else:
            levels.append("없음")
    return levels


def level_since(days: list[tuple[date, float]], levels: list[str]) -> date | None:
    """마지막 날과 같은 단계가 (날짜 빈틈 없이) 이어진 첫 날. '없음'이면 None."""
    if not levels or levels[-1] == "없음":
        return None
    i = len(levels) - 1
    while i > 0 and levels[i - 1] == levels[-1] and days[i][0] - days[i - 1][0] == timedelta(days=1):
        i -= 1
    return days[i][0]


@router.get("/api/status")
def status(farm_id: str | None = None, response: Response = None):
    try:
        fid = int(farm_id) if farm_id else None
    except ValueError:
        raise HTTPException(400, "farm_id는 숫자여야 해요")

    with connect() as c:
        if fid is None:  # farm_id가 없으면 첫 양식장 (시연은 1곳)
            farm = c.execute("SELECT region FROM farms ORDER BY farm_id LIMIT 1").fetchone()
        else:
            farm = c.execute("SELECT region FROM farms WHERE farm_id = %s", (fid,)).fetchone()
        if not farm:
            raise HTTPException(404, "양식장 정보가 없어요")
        region = farm["region"]

        rows = c.execute(
            """
            SELECT DISTINCT ON (measured_date) measured_date, water_temp, source
            FROM water_status
            WHERE region = %s
              AND water_temp IS NOT NULL
              AND measured_date >= (SELECT MAX(measured_date) FROM water_status WHERE region = %s) - %s
            ORDER BY measured_date, status_id DESC
            """,
            (region, region, LOOKBACK_DAYS),
        ).fetchall()

    if not rows:
        raise HTTPException(503, f"{region} 해역의 수온 자료가 아직 없어요")

    days = [(r["measured_date"], float(r["water_temp"])) for r in rows]
    levels = judge_levels(days)
    since = level_since(days, levels)

    return {
        "region": region,
        "water_temp": days[-1][1],
        "alert_level": levels[-1],
        "alert_since": since.isoformat() if since else None,
        "source": rows[-1]["source"],
        "checked_at": datetime.now(KST).isoformat(timespec="seconds"),
    }
