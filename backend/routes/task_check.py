"""
POST /api/tasks/check — 할 일 완료 체크 저장 (날짜별, F-02)
약속 id: task_check (project.json api). 담당 역할: backend
응답 모양 (칸 이름·자료형을 바꾸려면 먼저 팀에 알리기):
    ok: bool (필수)
    done_count: int (필수)
    total: int (필수)

흐름
    1. 보낸 값 확인: farm_id·task_id는 숫자, date는 YYYY-MM-DD(없으면 오늘), done은 true/false
    2. 양식장과 할 일이 표에 있는지 확인 (없으면 404)
    3. task_checks에 한 줄 추가 (같은 날 다시 누르면 새 줄 → 읽을 때는 마지막 줄을 쓴다)
    4. done_count·total은 GET /api/tasks와 같은 함수로 다시 센다 → 두 API 숫자가 항상 같다
"""
from datetime import date as Date, datetime

from fastapi import APIRouter, Body, HTTPException, Response  # noqa: F401

from ..db import connect
from .tasks import KST, tasks

router = APIRouter()


@router.post("/api/tasks/check")
def task_check(payload: dict = Body(default={}), response: Response = None):
    try:
        farm_id = int(payload["farm_id"])
        task_id = int(payload["task_id"])
        day = Date.fromisoformat(payload["date"]) if payload.get("date") else datetime.now(KST).date()
    except (KeyError, TypeError, ValueError):
        raise HTTPException(400, "farm_id·task_id는 숫자, date는 YYYY-MM-DD 여야 해요")
    done = payload.get("done")
    if not isinstance(done, bool):
        raise HTTPException(400, "done은 true 또는 false 여야 해요")

    with connect() as c:
        if not c.execute("SELECT 1 FROM farms WHERE farm_id = %s", (farm_id,)).fetchone():
            raise HTTPException(404, "양식장 정보가 없어요")
        if not c.execute("SELECT 1 FROM task_templates WHERE task_id = %s", (task_id,)).fetchone():
            raise HTTPException(404, "없는 할 일이에요")
        c.execute(
            "INSERT INTO task_checks (farm_id, task_id, check_date, done) VALUES (%s, %s, %s, %s)",
            (farm_id, task_id, day, done),
        )

    # 저장이 끝난 뒤 오늘 할 일 목록 기준으로 다시 센다
    summary = tasks(farm_id=str(farm_id), date=day.isoformat())
    return {"ok": True, "done_count": summary["done_count"], "total": summary["total"]}
