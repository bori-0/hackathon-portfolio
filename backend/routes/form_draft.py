"""
POST /api/forms/draft — 말하듯 한 문장 → 맞는 기록물 양식(11종) 제안 + 그 양식의 칸을 채운 초안 (S-18 말로 서류 쓰기)
약속 id: form_draft (project.json api). 담당 역할: ai
요청: {"text": "어제 3번 수조 광어 40마리 폐사", "form_key": ""}  — form_key를 주면 그 양식으로만 채운다 (어민이 고른 양식)
응답 모양 (칸 이름·자료형을 바꾸려면 먼저 팀에 알리기):
    draft: any (필수)
      - 정리됨: {"form_key": str, "candidates": [str], "fields": {칸: 값}, "missing": [필수인데 빈 칸]}
                fields에 없는 칸은 화면이 '확인 필요'로 보여 준다 (지어내지 않기, N-01)
      - 못 함:  "정리하지 못했어요" (문자열) → 화면이 양식을 직접 고르고 입력하게 한다 (N-02)
프롬프트: ai/prompts/form_draft.md — {forms_guide}는 backend/forms_spec.py에서 만들어 넣는다 (칸 목록이 어긋나지 않게).
AI 답은 그대로 믿지 않는다: 양식 키는 11종 안에서만, 칸은 AI가 채워도 되는 칸만, 값은 자료형 검사를 통과한 것만 남긴다.
"""
import datetime
import json
import re

from fastapi import APIRouter, Body, HTTPException, Response

from .. import ai_client, forms_spec, jeju_glossary
from ._mock import mock

router = APIRouter()

FAIL = "정리하지 못했어요"
PHONE = re.compile(r"(?<!\d)0\d{1,2}[-. ]?\d{3,4}[-. ]?\d{4}(?!\d)")


def parse_form_draft(answer: str, today: str, fixed: str = ""):
    """AI 답(문자열)에서 양식 초안을 꺼낸다. 꺼낼 수 없으면 None."""
    m = re.search(r"\{.*\}", answer or "", re.S)
    if not m:
        return None
    try:
        d = json.loads(m.group(0))
    except ValueError:
        return None
    if not isinstance(d, dict):
        return None
    key = fixed or str(d.get("form_key") or "").strip()
    if key not in forms_spec.FORMS:
        return None
    raw = d.get("fields") if isinstance(d.get("fields"), dict) else {}
    fields = {}
    for f in forms_spec.FORMS[key]["fields"]:
        if not f["ai"]:
            continue  # 사람 이름·진단 결과·검사의뢰 항목은 AI가 채우지 않는다
        try:
            v = forms_spec.clean(f, raw.get(f["key"]), today)
        except forms_spec.Bad:
            v = None  # 모양이 틀린 값은 버리고 '확인 필요'로 둔다
        if isinstance(v, str):
            v = PHONE.sub("(연락처 생략)", v)
            if FAIL in v:
                v = None
        if v is not None:
            fields[f["key"]] = v
    if not fields:
        return None
    cands = [c for c in (d.get("candidates") or []) if isinstance(c, str) and c in forms_spec.FORMS and c != key][:2]
    missing = [f["key"] for f in forms_spec.FORMS[key]["fields"] if f["required"] and f["key"] not in fields]
    return {"form_key": key, "candidates": cands, "fields": fields, "missing": missing}


@router.post("/api/forms/draft")
def form_draft(payload: dict = Body(default={}), response: Response = None):
    message = str(payload.get("text", "")).strip()[:1000]
    fixed = str(payload.get("form_key") or "").strip()
    if fixed and fixed not in forms_spec.FORMS:
        raise HTTPException(400, "form_key(양식)를 확인해 주세요")
    today = datetime.date.today().isoformat()
    if not message:
        return {"draft": FAIL}  # 빈 입력은 AI를 부르지 않는다
    hint = (f"어민이 고른 양식은 {fixed}이야. form_key는 {fixed}로 하고 candidates는 빈 목록으로 둔다."
            if fixed else "어민이 아직 양식을 고르지 않았어. 문장을 보고 가장 맞는 양식을 고른다.")
    try:
        answer, is_mock = ai_client.chat(message, prompt="form_draft.md", today=today, form_hint=hint,
                                          forms_guide=forms_spec.prompt_guide(),
                                          jeju_words=jeju_glossary.prompt_text(message))
    except ai_client.AILimit:
        raise  # 429로 안내 (main.py)
    except Exception:
        raise HTTPException(502, "AI가 답하지 못했어요. 양식을 골라 직접 입력해 주세요")  # 입력이 섞일 수 있어 오류 내용은 남기지 않음
    if is_mock:
        key = fixed or "mortality"
        sample = {"mortality": {"record_date": today, "tank_no": "3", "dead_count": 40}}.get(key, {})
        return mock(response, {"draft": {"form_key": key, "candidates": [] if fixed else ["damage_report"], "fields": sample,
                                         "missing": [f["key"] for f in forms_spec.FORMS[key]["fields"] if f["required"] and f["key"] not in sample]}})
    return {"draft": parse_form_draft(answer, today, fixed) or FAIL}
