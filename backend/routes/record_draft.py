"""
POST /api/records/draft — 말하듯 쓴 문장 → 기록 초안 (F-04, 핵심 AI 기능). 목표 5초, 실패하면 화면이 직접 입력 칸을 보여 줌
약속 id: record_draft (project.json api). 담당 역할: ai
응답 모양 (칸 이름·자료형을 바꾸려면 먼저 팀에 알리기):
    draft: any (필수)
진짜로 만들면 mock(...)을 지우고 실제 값을 돌려준다.
"""
from fastapi import APIRouter, Body, Response  # noqa: F401

from .. import ai_client

router = APIRouter()


@router.post("/api/records/draft")
def record_draft(payload: dict = Body(default={}), response: Response = None):
    message = str(payload.get("text", "")).strip()
    answer, is_mock = ai_client.chat(message, history=payload.get("history"))
    if is_mock:
        response.headers["X-Mock"] = "1"
    return {"draft": answer}
