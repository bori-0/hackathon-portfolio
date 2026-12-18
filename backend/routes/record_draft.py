"""
POST /api/records/draft — 말하듯 쓴 문장 → 기록 초안 (F-04, 핵심 AI 기능). 목표 5초, 실패하면 화면이 직접 입력 칸을 보여 줌
약속 id: record_draft (project.json api). 담당 역할: ai
응답 모양 (칸 이름·자료형을 바꾸려면 먼저 팀에 알리기):
    draft: any (필수)
      - 정리됨:  {"record_date": "YYYY-MM-DD" | null, "kind": "폐사|대응|할 일|기타", "fish_count": int | null, "content": str}
                 null인 칸은 화면이 '확인 필요'로 보여 준다 (지어내지 않기, N-01)
      - 못 함:   "정리하지 못했어요" (문자열) → 화면이 직접 입력 칸을 보여 준다 (N-02)
AI 답은 그대로 믿지 않고 코드가 칸마다 검사한다: 날짜 형식·미래 날짜, 종류 목록, 마릿수 정수.
제주어: 문장 속 낱말을 제주어사전(jeju_words)에서 찾아 프롬프트 {jeju_words} 칸에 풀이로 넣는다 (backend/jeju_glossary.py).
"""
import datetime
import json
import re

from fastapi import APIRouter, Body, HTTPException, Response

from .. import ai_client, jeju_glossary
from ._mock import mock

router = APIRouter()

KINDS = ("폐사", "대응", "할 일", "기타")
FAIL = "정리하지 못했어요"
jeju_glossary.preload()  # 서버가 켜질 때 사전을 뒤에서 미리 읽어 둔다 (첫 요청을 기다리게 하지 않음)
PHONE = re.compile(r"(?<!\d)0\d{1,2}[-. ]?\d{3,4}[-. ]?\d{4}(?!\d)")  # 한글이 바로 붙어도 잡히게 숫자 기준 경계


def _date(v, today: str):
    """YYYY-MM-DD만 받는다. 오늘보다 뒤 날짜는 지어낸 것으로 보고 비운다."""
    if not isinstance(v, str):
        return None
    try:
        d = datetime.date.fromisoformat(v.strip()).isoformat()
    except ValueError:
        return None
    return d if d <= today else None


def _count(v):
    """0 이상의 정수만 받는다 ("32"도 32로). 그 밖에는 비운다."""
    if isinstance(v, bool):
        return None
    if isinstance(v, int):
        return v if v >= 0 else None
    if isinstance(v, str) and v.strip().isdigit():
        return int(v.strip())
    return None


def parse_draft(answer: str, today: str):
    """AI 답(문자열)에서 초안을 꺼낸다. 꺼낼 수 없으면 None."""
    m = re.search(r"\{.*\}", answer or "", re.S)
    if not m:
        return None
    try:
        d = json.loads(m.group(0))
    except ValueError:
        return None
    if not isinstance(d, dict):
        return None
    content = str(d.get("content") or "").strip()[:200]
    if not content or FAIL in content:  # 내용 칸에 '정리하지 못했어요'를 넣은 초안도 정리 못 한 것으로 본다
        return None
    content = PHONE.sub("(연락처 생략)", content)  # 개인정보: 전화번호는 초안에 남기지 않는다
    return {
        "record_date": _date(d.get("record_date"), today),
        "kind": d.get("kind") if d.get("kind") in KINDS else "기타",
        "fish_count": _count(d.get("fish_count")),
        "content": content,
    }


@router.post("/api/records/draft")
def record_draft(payload: dict = Body(default={}), response: Response = None):
    message = str(payload.get("text", "")).strip()[:1000]
    today = datetime.date.today().isoformat()  # 프롬프트 {today} — "오늘·어제"를 날짜로 바꾸는 기준
    if not message:
        return {"draft": FAIL}  # 빈 입력은 AI를 부르지 않는다 (무료 한도 아끼기)
    try:
        answer, is_mock = ai_client.chat(message, history=payload.get("history"), today=today,
                                          jeju_words=jeju_glossary.prompt_text(message))
    except ai_client.AILimit:
        raise  # 429로 안내 (main.py)
    except Exception:
        raise HTTPException(502, "AI가 답하지 못했어요. 직접 입력해 주세요")  # AI 오류 내용(입력 포함 가능)은 남기지 않음
    if is_mock:
        return mock(response, {"draft": {"record_date": today, "kind": "폐사", "fish_count": 30, "content": "(mock) 광어 30마리 폐사"}})
    return {"draft": parse_draft(answer, today) or FAIL}
