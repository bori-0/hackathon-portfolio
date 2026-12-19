"""
기록물 양식 11종의 칸 정의 — 화면(S-18)·AI 초안(form_draft)·저장(form_save)·목록(form_records)이 같이 쓴다.
기준: db/schema/record_forms.sql(양식 목록) + db/schema/rec_*.sql·tanks.sql(저장 표). 표 칸을 바꾸면 여기도 같이 고친다.

칸 정의
  key      표의 칸 이름 (영문)
  label    화면에 보이는 이름
  type     date · int · num · text · bool · choice · tags
  required 비우면 저장하지 않는다 (표의 NOT NULL과 같게)
  ai       AI가 말에서 채워도 되는 칸인지. 사람 이름(작성자·처방자), 전문가 판정(진단 결과),
           사람이 직접 고르는 칸(검사의뢰 항목)은 AI가 채우지 않는다 (CLAUDE.md 6장 · N-01)
  future   미래 날짜를 받는 칸 (휴약 만료일처럼 처방에 적힌 날짜). 나머지 날짜는 오늘보다 뒤면 비운다
"""
import datetime


def F(key, label, type="text", required=False, ai=True, choices=None, future=False):
    return {"key": key, "label": label, "type": type, "required": required, "ai": ai,
            "choices": choices or [], "future": future}


SIZES = ["작은고기", "큰고기"]
TEST_ITEMS = ["세균성·곰팡이성", "기생충성", "바이러스성", "기타"]

# form_key → 저장 표, 번호 칸, 대표 날짜 칸, 칸 목록 (순서는 record_forms.sort_order와 같게)
FORMS = {
    "mortality": {"table": "rec_mortality", "id": "mortality_id", "date": "record_date", "fields": [
        F("record_date", "날짜", "date", True), F("tank_no", "수조 번호", required=True),
        F("dead_count", "폐사 마릿수", "int", True), F("size_class", "크기", "choice", choices=SIZES),
        F("symptom_note", "증상 메모"), F("action", "조치"), F("water_temp", "수온(℃)", "num"),
        F("author", "작성자", ai=False)]},
    "daily_care": {"table": "rec_daily_care", "id": "care_id", "date": "record_date", "fields": [
        F("record_date", "날짜", "date", True), F("tank_no", "수조 번호", required=True),
        F("water_temp", "수온(℃)", "num"), F("dissolved_oxygen", "용존산소(mg/L)", "num"),
        F("water_color", "물 색·탁도"), F("special_note", "특이사항(태풍·호우·적조)"),
        F("dead_removed", "폐사어 반출"), F("author", "작성자", ai=False)]},
    "disease": {"table": "rec_disease", "id": "disease_id", "date": "onset_date", "fields": [
        F("onset_date", "발생일", "date", True), F("tank_no", "수조 번호", required=True),
        F("symptom", "증상"), F("diagnosis", "진단 결과(전문가 진단을 옮겨 적기)", ai=False),
        F("diagnosed_by", "진단자", ai=False), F("environment", "당시 환경(수온 등)"),
        F("action", "조치(격리·소독)"), F("progress", "경과")]},
    "medicine": {"table": "rec_medicine", "id": "medicine_id", "date": "used_date", "fields": [
        F("used_date", "사용일", "date", True), F("tank_no", "수조 번호", required=True),
        F("medicine_name", "약품·소독제명", required=True), F("amount", "사용량(처방 그대로)"),
        F("purpose", "목적"), F("prescriber", "처방자", ai=False),
        F("withdrawal_end_date", "휴약 만료일(처방대로)", "date", future=True), F("author", "작성자", ai=False)]},
    "stocking": {"table": "rec_stocking", "id": "stocking_id", "date": "stocked_date", "fields": [
        F("stocked_date", "입식일", "date", True), F("tank_no", "수조 번호", required=True),
        F("fish_count", "마릿수", "int"), F("size", "크기"), F("supplier", "구입처"),
        F("health_cert_checked", "건강증명서(또는 결과통지서) 확인", "bool"),
        F("reported_date", "신고일", "date"), F("author", "작성자", ai=False)]},
    "shipment": {"table": "rec_shipment", "id": "shipment_id", "date": "shipped_date", "fields": [
        F("shipped_date", "출하일", "date", True), F("tank_no", "수조 번호", required=True),
        F("fish_count", "마릿수", "int"), F("weight_kg", "중량(kg)", "num"), F("buyer", "거래처"),
        F("withdrawal_checked", "휴약기간 확인", "bool"), F("reported_date", "신고일", "date"),
        F("author", "작성자", ai=False)]},
    "tank_status": {"table": "tanks", "id": "tank_id", "date": "updated_date", "fields": [
        F("tank_no", "수조 번호", required=True), F("species", "품종"),
        F("current_count", "현재 마릿수", "int"), F("avg_weight_g", "평균 무게(g)", "num"),
        F("stocked_date", "입식일", "date"), F("recent_water_temp", "최근 수온(℃)", "num"),
        F("recent_dead_count", "최근 폐사 마릿수", "int"), F("updated_date", "갱신일", "date")]},
    "disease_test_request": {"table": "rec_disease_test_request", "id": "request_id", "date": "request_date", "fields": [
        F("species", "품종"), F("culture_amount", "양식량"), F("main_symptoms", "주요 임상증상"),
        F("sick_amount_period", "발병량(기간)"), F("dead_amount_period", "폐사량(기간)"),
        F("test_items", "검사의뢰 항목(직접 고르기)", "tags", ai=False, choices=TEST_ITEMS),
        F("request_date", "의뢰일", "date")]},
    "disease_test_result": {"table": "rec_disease_test_result", "id": "result_id", "date": "received_date", "fields": [
        F("received_date", "수령일", "date", True), F("tank_no", "수조 번호"), F("institution", "감정기관"),
        F("result_summary", "감정 결과(받은 서류를 옮겨 적기)"), F("file_location", "파일·사진 보관 위치"),
        F("author", "작성자", ai=False)]},
    "water_test": {"table": "rec_water_test", "id": "water_test_id", "date": "test_date", "fields": [
        F("test_date", "검사일", "date", True), F("target", "대상(수조 번호·사육수·유입수)"),
        F("institution", "검사기관"), F("result_summary", "검사 항목·결과(요약)"),
        F("file_location", "파일·사진 보관 위치"), F("author", "작성자", ai=False)]},
    "damage_report": {"table": "rec_damage_report", "id": "damage_report_id", "date": "damage_date", "fields": [
        F("damage_date", "피해 발생일", "date", True), F("reported_date", "신고일", "date"),
        F("office", "신고처(읍·면·동)"), F("tank_no", "수조 번호"),
        F("damage_count", "피해 마릿수", "int"), F("size_class", "크기", "choice", choices=SIZES),
        F("cause", "피해 원인"), F("attachments", "첨부(사진·수온 기록 등)"),
        F("receipt_confirmed", "접수 확인", "bool"), F("author", "작성자", ai=False)]},
}

MAX_TEXT = 500
MAX_INT = 2_000_000_000


class Bad(ValueError):
    """칸 값이 모양에 맞지 않음 (저장 때는 400, AI 초안 때는 그 칸만 비운다)."""


def clean(field: dict, v, today: str):
    """칸 하나를 자료형에 맞게 고친다. 비어 있으면 None. 모양이 틀리면 Bad."""
    if v is None or (isinstance(v, str) and not v.strip()) or v == []:
        return None
    t = field["type"]
    if t == "date":
        if not isinstance(v, str):
            raise Bad("날짜는 YYYY-MM-DD")
        try:
            d = datetime.date.fromisoformat(v.strip()).isoformat()
        except ValueError:
            raise Bad("날짜는 YYYY-MM-DD")
        if d > today and not field["future"]:
            raise Bad("오늘보다 뒤 날짜")
        return d
    if t == "int":
        if isinstance(v, bool):
            raise Bad("정수")
        if isinstance(v, float) and v.is_integer():
            v = int(v)
        if isinstance(v, str) and v.strip().replace(",", "").isdigit():
            v = int(v.strip().replace(",", ""))
        if not isinstance(v, int) or v < 0 or v > MAX_INT:
            raise Bad("0 이상의 정수")
        return v
    if t == "num":
        if isinstance(v, bool):
            raise Bad("숫자")
        try:
            n = float(str(v).strip()) if isinstance(v, str) else float(v)
        except (TypeError, ValueError):
            raise Bad("숫자")
        if not (-50 <= n <= 1_000_000_000):
            raise Bad("숫자 범위")
        return round(n, 2)
    if t == "bool":
        if isinstance(v, bool):
            return v
        s = str(v).strip().lower()
        if s in ("true", "예", "네", "확인", "1"):
            return True
        if s in ("false", "아니요", "미확인", "0"):
            return False
        raise Bad("예/아니요")
    if t == "choice":
        s = str(v).strip()
        if s not in field["choices"]:
            raise Bad("목록에 있는 값")
        return s
    if t == "tags":
        items = v if isinstance(v, list) else [v]
        out = [str(x).strip() for x in items if str(x).strip()]
        if any(x not in field["choices"] for x in out):
            raise Bad("목록에 있는 값")
        return out or None
    if not isinstance(v, (str, int, float)) or isinstance(v, bool):
        raise Bad("글자")
    return str(v).strip()[:MAX_TEXT]


def public(form_key: str) -> list[dict]:
    """화면에 보내는 칸 목록 (future 같은 내부 표시는 뺀다)."""
    return [{k: f[k] for k in ("key", "label", "type", "required", "ai", "choices")} for f in FORMS[form_key]["fields"]]


def prompt_guide() -> str:
    """AI 프롬프트 {forms_guide} 칸 — 양식마다 AI가 채워도 되는 칸만 적는다 (프롬프트와 코드가 어긋나지 않게)."""
    names = {"mortality": "폐사일지", "daily_care": "사육관리일지", "disease": "어병관리대장", "medicine": "약품관리대장",
             "stocking": "입식일지", "shipment": "출하일지", "tank_status": "양어현황판",
             "disease_test_request": "병성감정의뢰서", "disease_test_result": "결과통지서",
             "water_test": "수질분석결과서", "damage_report": "어업피해신고서"}
    lines = []
    for key, spec in FORMS.items():
        # 글자 칸은 자료형을 적지 않는다 (프롬프트를 짧게: 무료 AI의 분당 토큰 한도)
        cols = ", ".join(f"{f['key']}({f['label'].split('(')[0]}"
                         + (f", {'/'.join(f['choices'])}" if f["choices"] else "" if f["type"] == "text" else f", {f['type']}") + ")"
                         for f in spec["fields"] if f["ai"])
        lines.append(f"- {key} = {names[key]}: {cols}")
    return "\n".join(lines)
