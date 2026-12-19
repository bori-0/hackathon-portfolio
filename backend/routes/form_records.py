"""
GET /api/forms/records — 양식별로 저장한 기록 목록 (S-18 '최근 저장한 기록', 최신 20건)
약속 id: form_records (project.json api). 담당 역할: backend
요청: ?farm_id=1&form_key=mortality
응답 모양 (칸 이름·자료형을 바꾸려면 먼저 팀에 알리기):
    records: list (필수)
    records[].record_id: int · records[].date: date | null (양식의 대표 날짜) · records[].fields: dict (칸 이름 → 값)
"""
import datetime
import decimal

from fastapi import APIRouter, HTTPException

from .. import forms_spec
from ..db import connect

router = APIRouter()


def _plain(v):
    if isinstance(v, decimal.Decimal):
        return float(v)
    if isinstance(v, (datetime.date, datetime.datetime)):
        return v.isoformat()[:10]
    return v


@router.get("/api/forms/records")
def form_records(farm_id: str = "", form_key: str = ""):
    if not farm_id.strip().isdigit():
        raise HTTPException(400, "farm_id(양식장 번호)가 필요해요")
    if form_key not in forms_spec.FORMS:
        raise HTTPException(400, "form_key(양식)를 확인해 주세요")
    spec = forms_spec.FORMS[form_key]
    keys = [f["key"] for f in spec["fields"]]
    with connect() as c:
        if not c.execute("SELECT 1 FROM farms WHERE farm_id = %s", (int(farm_id),)).fetchone():
            raise HTTPException(404, "양식장을 찾을 수 없어요")
        rows = c.execute(
            f"SELECT {spec['id']} AS id, {', '.join(keys)} FROM {spec['table']} WHERE farm_id = %s "
            f"ORDER BY {spec['date']} DESC NULLS LAST, {spec['id']} DESC LIMIT 20", (int(farm_id),)).fetchall()
    return {"records": [{
        "record_id": int(r["id"]), "date": _plain(r[spec["date"]]),
        "fields": {k: _plain(r[k]) for k in keys if r[k] is not None},
    } for r in rows]}
