"""
POST /api/shipment/compare — 지금 출하 vs 더 키우기 손익 기준 비교 (F-03). 계산은 코드, 근거 없는 값은 needs_check=true
약속 id: shipment (project.json api). 담당 역할: backend
응답 모양 (칸 이름·자료형을 바꾸려면 먼저 팀에 알리기):
    options: list (필수)
    options[].choice: str (필수)
    options[].basis: str (필수)
    options[].amount: number
    options[].unit: str
    options[].needs_check: bool (필수)
    note: str

계산 기준: 기획서 5-4 · 기능정의서 F-03
    1. 보낸 값 확인: fish_count(마릿수)·avg_weight_kg(평균 무게)는 0보다 큰 숫자
    2. 대상은 출하 크기(ship_size_kg, 전장 30cm·500g) 이상 수조뿐. 미만이면 '지금 출하' 선택지를 보내지 않는다
    3. 지금 가격: 어가가 넣는 값(연결 약속에 칸이 생기기 전까지는 fish_prices 제주 위판가로 대신)
       = 평균 무게와 비슷한 크기의 kg당 단가 × 평균 무게 (±0.1kg, 거래 20건 미만이면 ±0.2·±0.3kg)
    4. 나중 가격 = 지금 가격 × (1 + later_growth_rate)  ← 시연 가정 +20% [가정]
    5. 죽을 때 받는 돈 (마리당)
       특약 없음 = 재난지원금. 성어(adult_weight_kg 이상)는 큰고기 단가 × 50%, 아니면 치어 단가 × 50%
                   (고시 제2026-95호 · 대통령령 별표 1 제2호바목2)
       특약 있음 = 보험금. 위판가 × 90%(insurance_coverage) × (1 − 자기부담률)  (해수부 설명자료 2026-08-10)
                   위판가는 지금 가격으로 대신 [가정], 자기부담 기본 20% [가정], 범위 10~40%도 함께 보여 준다
       특약 여부를 받는 칸이 아직 없어서 두 경우를 모두 보여 준다
    6. 기준선 = (나중 가격 − 지금 가격) ÷ (나중 가격 − 죽을 때 받는 돈)
       = 더 키우는 동안 이 비율보다 많이 죽으면 지금 파는 쪽이 손익상 낫다는 뜻
    7. 값이 없거나(NULL) 확인되지 않은(verified=false) 값이 섞이면 needs_check=true (N-01)
    판단은 어가가 한다. 코드는 기준선만 계산하고 '팔아라/키워라'를 말하지 않는다
"""
from fastapi import APIRouter, Body, HTTPException, Response  # noqa: F401

from ..db import connect

router = APIRouter()

MIN_DEALS = 20  # 크기 범위 안 거래가 이보다 적으면 범위를 넓힌다
DEDUCTIBLE_RANGE = (0.4, 0.1)  # 자기부담금 선택 범위 10~40% (해수부 설명자료 2026-08-10)
NOTE = "버티는 동안의 사료·전기·산소 비용과 출하 비용은 계산에 넣지 않았어요. 판단은 양식장 상황을 보고 직접 해 주세요."


def to_per_fish(ref: dict | None, avg_weight_kg: float) -> float | None:
    """기준값 한 줄 → 마리당 가격. 값이 없거나 단위를 모르면 None."""
    if not ref or ref["value"] is None:
        return None
    if ref["unit"] == "원/마리":
        return float(ref["value"])
    if ref["unit"] == "원/kg":
        return float(ref["value"]) * avg_weight_kg
    return None


def market_price(c, weight_kg: float) -> dict | None:
    """fish_prices 최근 달에서 이 무게에 맞는 kg당 단가. 맞는 크기가 없으면 None."""
    rows = c.execute(
        "SELECT size_kg, deal_count, price_median, unit_verified, source, month FROM fish_prices "
        "WHERE month = (SELECT MAX(month) FROM fish_prices)"
    ).fetchall()
    for window in (0.1, 0.2, 0.3):
        near = [r for r in rows if abs(float(r["size_kg"]) - weight_kg) <= window + 1e-9]
        deals = sum(r["deal_count"] for r in near)
        if deals >= MIN_DEALS or (window == 0.3 and near):
            price = sum(r["price_median"] * r["deal_count"] for r in near) / deals
            return {
                "value": round(price), "unit": "원/kg", "verified": all(r["unit_verified"] for r in near),
                "source": f"{near[0]['source']}, {weight_kg - window:.1f}~{weight_kg + window:.1f}kg {deals}건",
            }
    return None


def break_even(now: float, later: float, dead: float) -> float | None:
    """기준선(%). 분모가 0 이하라 계산이 안 되면 None, 분자가 0 이하면 0%."""
    if later - dead <= 0:
        return None
    return round(max(0.0, (later - now) / (later - dead)) * 100, 1)


@router.post("/api/shipment/compare")
def shipment(payload: dict = Body(default={}), response: Response = None):
    try:
        fish_count = int(payload["fish_count"])
        avg_weight = float(payload["avg_weight_kg"])
        if fish_count <= 0 or avg_weight <= 0:
            raise ValueError
    except (KeyError, TypeError, ValueError):
        raise HTTPException(400, "fish_count(마릿수)와 avg_weight_kg(평균 무게)는 0보다 큰 숫자여야 해요")

    with connect() as c:
        refs = {r["ref_key"]: r for r in c.execute("SELECT ref_key, value, unit, source, verified FROM shipment_refs").fetchall()}
        market = market_price(c, avg_weight)

    def num(key):
        """비율·무게 같은 숫자 기준값. (값, 확인 여부)"""
        ref = refs.get(key)
        return (float(ref["value"]) if ref and ref["value"] is not None else None), bool(ref and ref["verified"])

    def won(key):
        """마리당 가격 기준값. (값, 확인 여부, 출처)"""
        ref = refs.get(key)
        return to_per_fish(ref, avg_weight), bool(ref and ref["verified"]), (ref or {}).get("source")

    # 출하 크기 미만이면 '지금 출하' 선택지가 없다 (기획서 5-4)
    ship_size, ship_size_ok = num("ship_size_kg")
    if ship_size is not None and avg_weight < ship_size:
        return {
            "options": [{
                "choice": "더 키우기",
                "basis": f"평균 무게 {avg_weight:g}kg가 출하 크기({ship_size:g}kg) 미만이라 지금 출하 선택지가 없어요",
                "needs_check": not ship_size_ok,
            }],
            "note": NOTE,
        }

    # 지금 가격: 어가 입력 칸이 생기기 전까지 위판가로 대신, 위판가가 없으면 shipment_refs의 now_price
    if market:
        now, now_ok, now_src = to_per_fish(market, avg_weight), market["verified"], market["source"]
        now_txt = f"{now:,.0f}원/마리 (= {market['value']:,}원/kg × {avg_weight:g}kg)"
    else:
        now, now_ok, now_src = won("now_price")
        now_txt = f"{now:,.0f}원/마리" if now is not None else ""

    if now is None:
        ship_now = {"choice": "지금 출하", "basis": "지금 가격 자료가 없어요. 가격을 입력하세요", "needs_check": True}
        keep = {"choice": "더 키우기", "basis": "지금 가격이 없어 기준선을 계산할 수 없어요", "needs_check": True}
        return {"options": [ship_now, keep], "note": NOTE}

    ship_now = {
        "choice": "지금 출하",
        "basis": f"지금 가격 {now_txt} × {fish_count:,}마리 · 출처: {now_src or '없음'}",
        "amount": round(now * fish_count),
        "unit": "원",
        "needs_check": not now_ok,
    }

    # 나중 가격 = 지금 가격 × (1 + 상승률)  [시연 가정]
    growth, _ = num("later_growth_rate")
    later = now * (1 + growth) if growth is not None else None

    def rate_line(label, dead, detail):
        if later is None:
            return f"{label}: 나중 가격 기준이 없어 계산할 수 없어요"
        if dead is None:
            return f"{label}: 죽을 때 받는 돈 자료가 없어 계산할 수 없어요"
        rate = break_even(now, later, dead)
        if rate is None:
            return f"{label}: 나중 가격이 죽을 때 받는 돈보다 크지 않아 계산할 수 없어요"
        return f"{label}: 폐사율이 {rate}%를 넘으면 지금 파는 쪽이 손익상 나아요 (죽을 때 받는 돈 {dead:,.0f}원/마리 · {detail})"

    # 특약 없음: 성어면 큰고기 단가 × 50%, 아니면 치어 단가 × 50%
    adult, _ = num("adult_weight_kg")
    is_adult = adult is not None and avg_weight >= adult
    dead_no, _, src_no = won("dead_price_no_insurance" if is_adult else "dead_price_no_insurance_small")
    size_txt = f"성어 기준 {adult:g}kg {'이상' if is_adult else '미만'}" if adult is not None else "성어 기준 확인 필요"
    line_no = rate_line("특약 없음", dead_no, f"{size_txt} · 출처: {src_no}")

    # 특약 있음: 지금 가격 × 90% × (1 − 자기부담률)
    cover, _ = num("insurance_coverage")
    deduct, _ = num("deductible_rate_default")
    cover_src = (refs.get("insurance_coverage") or {}).get("source")
    if cover is not None and deduct is not None:
        dead_ins = now * cover * (1 - deduct)
        line_ins = rate_line(f"특약 있음(자기부담 {deduct:.0%} 가정)", dead_ins,
                             f"지금 가격 × {cover:.0%} × {1 - deduct:.0%}, 위판가는 지금 가격으로 대신 · 출처: {cover_src}")
        if later is not None:
            rng = [break_even(now, later, now * cover * (1 - d)) for d in DEDUCTIBLE_RANGE]
            if None not in rng:
                line_ins += f" · 자기부담 40%~10%면 {rng[0]}~{rng[1]}%"
    else:
        line_ins = rate_line("특약 있음", None, "")

    later_txt = (f"나중 가격 {later:,.0f}원/마리 = 지금 가격 × {1 + growth:g} (시연 가정, 근거 자료 없음)"
                 if later is not None else "나중 가격 기준 없음")
    keep = {
        "choice": "더 키우기",
        "basis": f"{line_no} · {line_ins} ({later_txt})",
        "needs_check": True,  # 특약 여부를 아직 받지 않고, 나중 가격이 가정값이라 항상 확인 필요
    }
    return {"options": [ship_now, keep], "note": NOTE}
