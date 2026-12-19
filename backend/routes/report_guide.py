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

흐름
    1. report_rules(신고처·기한·서류·근거)를 rule_id 순서대로 읽는다 (넣는 곳: scripts/seed_report_rules.py)
    2. end_date(재난 종료일)를 받으면 "재난 종료 후 N일" 규칙의 마감일과 남은 일수를 코드가 계산한다
       남은 일수 = (재난 종료일 + N일) − 오늘(한국 시간). 0이면 오늘까지, 음수면 기한이 지남
       end_date가 없거나 "지체 없이"처럼 날짜 기준이 없는 규칙은 days_left를 보내지 않는다
    3. verified=false인 규칙은 needs_check=true (N-01)
    근거 조문 원문: docs/refs/ (요령 제6조, 규정 제9조, 농어업재해대책법 제4조)
    신고와 청구는 어가가 직접 한다. 코드는 기한과 서류만 안내한다
"""
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Body, HTTPException, Response  # noqa: F401

from ..db import connect

router = APIRouter()


@router.get("/api/report-guide")
def report_guide(farm_id: str | None = None, end_date: str | None = None, response: Response = None):
    end = None
    if end_date:
        try:
            end = date.fromisoformat(end_date)
        except ValueError:
            raise HTTPException(400, "end_date(재난 종료일)는 YYYY-MM-DD 형식이어야 해요")
    today = datetime.now(ZoneInfo("Asia/Seoul")).date()

    with connect() as c:
        if farm_id is not None:
            if not farm_id.isdigit() or not c.execute("SELECT 1 FROM farms WHERE farm_id = %s", (int(farm_id),)).fetchone():
                raise HTTPException(404, "양식장을 찾을 수 없어요")
        rules = c.execute(
            "SELECT office, deadline_rule, days_after_end, docs, source, verified FROM report_rules ORDER BY rule_id"
        ).fetchall()
    if not rules:
        raise HTTPException(503, "신고 안내 규칙이 아직 없어요")

    steps = []
    for r in rules:
        step = {
            "office": r["office"],
            "deadline": r["deadline_rule"],
            "docs": list(r["docs"] or []),
            "source": r["source"],
            "needs_check": not r["verified"],
        }
        if r["days_after_end"] is not None:
            if end:
                due = end + timedelta(days=r["days_after_end"])
                left = (due - today).days
                step["days_left"] = left
                state = "기한이 지났어요" if left < 0 else ("오늘까지" if left == 0 else f"{due.isoformat()}까지")
                step["deadline"] = f"{r['deadline_rule']} ({state})"
            else:
                step["deadline"] = f"{r['deadline_rule']} (재난 종료일을 넣으면 남은 기한을 계산해요)"
        steps.append(step)
    return {"steps": steps}
