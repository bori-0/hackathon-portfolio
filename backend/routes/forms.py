"""
GET /api/forms — 기록물 양식 11종과 양식별 칸 목록 (S-18 양식·서류 작성)
약속 id: forms (project.json api). 담당 역할: backend
응답 모양 (칸 이름·자료형을 바꾸려면 먼저 팀에 알리기):
    forms: list (필수)
    forms[].form_key: str · name: str · when_to_use: str · basis: str(근거, N-01) · official: bool
    forms[].fields: list — {key, label, type(date|int|num|text|bool|choice|tags), required, ai, choices}
양식 이름·근거는 DB record_forms 표에서, 칸 목록은 backend/forms_spec.py에서 온다.
"""
from fastapi import APIRouter

from .. import forms_spec
from ..db import connect

router = APIRouter()


@router.get("/api/forms")
def forms():
    with connect() as c:
        rows = c.execute("SELECT form_key, name, when_to_use, basis, official FROM record_forms ORDER BY sort_order").fetchall()
    return {"forms": [{
        "form_key": r["form_key"], "name": r["name"], "when_to_use": r["when_to_use"],
        "basis": r["basis"], "official": bool(r["official"]), "fields": forms_spec.public(r["form_key"]),
    } for r in rows if r["form_key"] in forms_spec.FORMS]}
