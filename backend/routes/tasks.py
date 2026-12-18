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

흐름 (AI 없이 표만으로 동작 → N-02)
    1. farms 표에서 양식장의 해역을 찾는다
    2. 그 날짜까지의 water_status 수온으로 특보 단계를 코드가 판정한다
       (판정 규칙은 status API와 같은 judge_levels를 가져다 쓴다)
       그 날짜·전날 수온이 없으면 단계는 '확인 필요' (N-01)
    3. task_templates에서 그 단계의 할 일 + '공통'(질병 공통 점검)을 읽는다
    4. task_checks에서 그 날짜에 체크한 기록을 붙여 done을 정한다
"""
from datetime import date as Date, datetime, timedelta, timezone

from fastapi import APIRouter, Body, HTTPException, Response  # noqa: F401

from ..db import connect
from .status import LOOKBACK_DAYS, judge_levels

router = APIRouter()

KST = timezone(timedelta(hours=9))
UNKNOWN = "확인 필요"
COMMON = "공통"  # 모든 단계에 함께 보여 주는 할 일 (질병 공통 점검)


def level_on(c, region: str, day: Date) -> str:
    """day 기준 특보 단계. 수온 자료가 day나 전날에 없으면 '확인 필요'."""
    rows = c.execute(
        """
        SELECT DISTINCT ON (measured_date) measured_date, water_temp
        FROM water_status
        WHERE region = %s AND water_temp IS NOT NULL
          AND measured_date BETWEEN %s AND %s
        ORDER BY measured_date, status_id DESC
        """,
        (region, day - timedelta(days=LOOKBACK_DAYS), day),
    ).fetchall()
    if not rows or rows[-1]["measured_date"] < day - timedelta(days=1):
        return UNKNOWN
    return judge_levels([(r["measured_date"], float(r["water_temp"])) for r in rows])[-1]


@router.get("/api/tasks")
def tasks(farm_id: str | None = None, date: str | None = None, response: Response = None):
    try:
        fid = int(farm_id) if farm_id else None
        day = Date.fromisoformat(date) if date else datetime.now(KST).date()
    except ValueError:
        raise HTTPException(400, "farm_id는 숫자, date는 YYYY-MM-DD 여야 해요")

    with connect() as c:
        if fid is None:  # farm_id가 없으면 첫 양식장 (시연은 1곳)
            farm = c.execute("SELECT farm_id, region FROM farms ORDER BY farm_id LIMIT 1").fetchone()
        else:
            farm = c.execute("SELECT farm_id, region FROM farms WHERE farm_id = %s", (fid,)).fetchone()
        if not farm:
            raise HTTPException(404, "양식장 정보가 없어요")

        level = level_on(c, farm["region"], day)

        # 단계별 할 일 먼저, 공통 점검은 뒤에. 같은 날 체크를 여러 번 했으면 마지막 체크를 쓴다
        rows = c.execute(
            """
            SELECT t.task_id, t.title, t.reason, t.source, COALESCE(k.done, false) AS done
            FROM task_templates t
            LEFT JOIN LATERAL (
                SELECT done FROM task_checks
                WHERE farm_id = %s AND task_id = t.task_id AND check_date = %s
                ORDER BY check_id DESC LIMIT 1
            ) k ON true
            WHERE t.alert_level = %s OR t.alert_level = %s
            ORDER BY (t.alert_level = %s), t.sort_order, t.task_id
            """,
            (farm["farm_id"], day, level, COMMON, COMMON),
        ).fetchall()

    items = [
        {"task_id": r["task_id"], "title": r["title"], "reason": r["reason"], "source": r["source"], "done": r["done"]}
        for r in rows
    ]
    return {
        "date": day.isoformat(),
        "alert_level": level,
        "tasks": items,
        "done_count": sum(1 for t in items if t["done"]),
        "total": len(items),
    }
