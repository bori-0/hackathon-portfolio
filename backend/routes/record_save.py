"""
POST /api/records — 사용자가 확인·수정한 기록 저장 (모든 칸 수정 가능)
약속 id: record_save (project.json api). 담당 역할: backend
응답 모양 (칸 이름·자료형을 바꾸려면 먼저 팀에 알리기):
    record_id: int (필수)
    saved: bool (필수)

흐름 (F-04 말로 기록: S-04 말하기 → S-05 → S-06 기록 확인 [저장] → 여기 → S-08 기록 목록)
    1. farm_id(양식장 번호)를 확인한다. 없거나 숫자가 아니면 400, 없는 양식장이면 404 (records와 같게)
    2. 칸마다 검사한다. AI 초안을 어민이 고친 값이라도 그대로 믿지 않는다
       - record_date: YYYY-MM-DD 필수. 비어 있으면 400 (날짜를 지어내지 않음 → 화면이 '확인 필요'로 고치게 함)
       - kind: 폐사·대응·할 일·기타 중 하나
       - fish_count: 없으면 null로 저장 (0으로 바꾸지 않음). 음수·소수·글자는 400
       - content: 필수 (1000자까지)
    3. farm_records에 넣고 새 record_id를 돌려준다
    말한 원래 문장(raw_text)은 저장만 하고 로그·오류 메시지에 남기지 않는다 (개인정보가 섞일 수 있음)
"""
import datetime

from fastapi import APIRouter, Body, HTTPException, Response  # noqa: F401

from ..db import connect

router = APIRouter()

KINDS = ("폐사", "대응", "할 일", "기타")
MAX_TEXT = 1000


def _farm_id(v) -> int:
    s = "" if v is None or isinstance(v, bool) else str(v).strip()
    if not s.isdigit():
        raise HTTPException(400, "farm_id(양식장 번호)가 필요해요")
    return int(s)


def _date(v) -> str:
    if not isinstance(v, str) or not v.strip():
        raise HTTPException(400, "날짜(record_date)를 확인해 주세요")
    try:
        return datetime.date.fromisoformat(v.strip()).isoformat()
    except ValueError:
        raise HTTPException(400, "날짜(record_date)는 YYYY-MM-DD 모양이어야 해요")


def _count(v):
    """모르는 마릿수는 None (0으로 바꾸지 않기). 정수 모양만 받는다."""
    if v is None or (isinstance(v, str) and not v.strip()):
        return None
    n = None
    if isinstance(v, int) and not isinstance(v, bool):
        n = v
    elif isinstance(v, float) and v.is_integer():
        n = int(v)
    elif isinstance(v, str) and v.strip().isdigit():
        n = int(v.strip())
    if n is None or n < 0 or n > 2_000_000_000:  # INTEGER 칸 범위 안
        raise HTTPException(400, "마릿수(fish_count)는 0 이상의 정수여야 해요")
    return n


@router.post("/api/records")
def record_save(payload: dict = Body(default={}), response: Response = None):
    farm_id = _farm_id(payload.get("farm_id"))
    record_date = _date(payload.get("record_date"))
    kind = str(payload.get("kind") or "").strip()
    if kind not in KINDS:
        raise HTTPException(400, "종류(kind)는 폐사·대응·할 일·기타 중 하나여야 해요")
    fish_count = _count(payload.get("fish_count"))
    content = str(payload.get("content") or "").strip()
    if not content:
        raise HTTPException(400, "내용(content)을 적어 주세요")
    raw = payload.get("raw_text")
    raw_text = str(raw).strip()[:MAX_TEXT] or None if raw else None

    with connect() as c:
        if not c.execute("SELECT 1 FROM farms WHERE farm_id = %s", (farm_id,)).fetchone():
            raise HTTPException(404, "양식장을 찾을 수 없어요")
        row = c.execute(
            """INSERT INTO farm_records (farm_id, record_date, kind, fish_count, content, raw_text)
               VALUES (%s, %s, %s, %s, %s, %s) RETURNING record_id""",
            (farm_id, record_date, kind, fish_count, content[:MAX_TEXT], raw_text),
        ).fetchone()
    return {"record_id": int(row["record_id"]), "saved": True}
