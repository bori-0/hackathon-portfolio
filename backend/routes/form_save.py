"""
POST /api/forms/save — 어민이 확인한 양식 기록을 양식별 표(rec_* · tanks)에 저장 (S-18 [저장])
약속 id: form_save (project.json api). 담당 역할: backend
요청: {"farm_id": 1, "form_key": "mortality", "fields": {"record_date": "2026-08-01", "tank_no": "3", ...}}
응답 모양 (칸 이름·자료형을 바꾸려면 먼저 팀에 알리기):
    form_key: str (필수) · record_id: int (필수) · saved: bool (필수)
칸은 backend/forms_spec.py 정의대로 하나씩 검사한다 (AI 초안을 어민이 고친 값이라도 그대로 믿지 않음).
  - 모르는 칸 이름은 버린다. 필수 칸이 비었거나 모양이 틀리면 400 (어느 칸인지 알려 줌)
  - 양어현황판(tank_status)은 수조 번호마다 한 줄이라 같은 수조면 고쳐 쓴다
입력 값은 로그·오류 메시지에 남기지 않는다 (개인정보가 섞일 수 있음).
"""
import datetime

from fastapi import APIRouter, Body, HTTPException

from .. import forms_spec
from ..db import connect

router = APIRouter()


def _farm_id(v) -> int:
    s = "" if v is None or isinstance(v, bool) else str(v).strip()
    if not s.isdigit():
        raise HTTPException(400, "farm_id(양식장 번호)가 필요해요")
    return int(s)


def check_fields(form_key: str, fields) -> dict:
    """양식 칸을 검사해 저장할 값만 돌려준다."""
    if not isinstance(fields, dict):
        raise HTTPException(400, "fields(칸 값)가 필요해요")
    today = datetime.date.today().isoformat()
    out = {}
    for f in forms_spec.FORMS[form_key]["fields"]:
        try:
            v = forms_spec.clean(f, fields.get(f["key"]), today)
        except forms_spec.Bad as e:
            raise HTTPException(400, f"'{f['label']}' 칸을 확인해 주세요 ({e})")
        if v is None and f["required"]:
            raise HTTPException(400, f"'{f['label']}' 칸은 꼭 적어야 해요")
        if v is not None:
            out[f["key"]] = v
    return out


@router.post("/api/forms/save")
def form_save(payload: dict = Body(default={})):
    farm_id = _farm_id(payload.get("farm_id"))
    form_key = str(payload.get("form_key") or "").strip()
    if form_key not in forms_spec.FORMS:
        raise HTTPException(400, "form_key(양식)를 확인해 주세요")
    spec = forms_spec.FORMS[form_key]
    vals = check_fields(form_key, payload.get("fields"))
    if form_key == "tank_status" and "updated_date" not in vals:
        vals["updated_date"] = datetime.date.today().isoformat()  # 갱신일은 저장한 날

    cols = ["farm_id", *vals.keys()]  # 칸 이름은 forms_spec에 적힌 것만 들어간다 (사용자 입력이 SQL에 섞이지 않음)
    sql = f"INSERT INTO {spec['table']} ({', '.join(cols)}) VALUES ({', '.join(['%s'] * len(cols))})"
    if form_key == "tank_status":
        upd = [k for k in vals if k != "tank_no"]
        sql += " ON CONFLICT (farm_id, tank_no) DO " + (
            "UPDATE SET " + ", ".join(f"{k} = EXCLUDED.{k}" for k in upd) if upd else "UPDATE SET tank_no = EXCLUDED.tank_no")
    sql += f" RETURNING {spec['id']} AS id"
    with connect() as c:
        if not c.execute("SELECT 1 FROM farms WHERE farm_id = %s", (farm_id,)).fetchone():
            raise HTTPException(404, "양식장을 찾을 수 없어요")
        row = c.execute(sql, (farm_id, *vals.values())).fetchone()
    return {"form_key": form_key, "record_id": int(row["id"]), "saved": True}
