"""
F-03 결정 카드(shipment)에 쓰는 데이터를 넣는다. 공유 DB에는 이미 들어 있고, 새 DB(시연용·Docker·자동 검사)를 만들 때 돌린다.
  1) shipment_refs: 계산 기준값과 출처 (출하 크기, 죽을 때 받는 돈, 보험 기준 등). verified=false면 화면에 '확인 필요'
  2) fish_prices:   제주 넙치 크기별 위판가 (data/fish_prices.csv)
     원본은 해양수산부_일자별위탁판매현황 CSV이고, scripts/load_fish_prices.py로 크기별로 묶은 결과를 저장해 둔 것
실행: python scripts/seed_shipment_refs.py   (여러 번 돌려도 같은 결과. 목록에 없는 기준값은 지움)
"""
import csv
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from dotenv import load_dotenv  # noqa: E402

load_dotenv(".env")
from backend.db import connect  # noqa: E402

# (ref_key, value, unit, verified, source) — 값을 바꾸면 출처도 같이 고친다 (N-01)
REFS = [
    ('ship_size_kg', 0.5, 'kg', True,
     '출하 크기 = 넙치 성어 전장 30cm(500g) 이상(기능정의서 F-03, 기획서 5-4). 근거: 「자연재난조사 및 복구계획 수립 지침」 별표 「자연재난에 대한 피해조사 및 복구계획수립 요령」 2.바.(3) 수산생물 등의 입식, 표준사육기준(해상가두리) — 넙치 성어 30(500), 소요기간 12개월'),
    ('adult_weight_kg', 0.5, 'kg', True,
     '넙치 성어 전장 30cm(체중 500g) 이상, 치어 15cm 미만·중간어는 그 사이. 크기 구분은 소요기간 기준, 확인이 어려우면 전장·체중 적용. 근거: 「자연재난조사 및 복구계획 수립 지침」 별표 「자연재난에 대한 피해조사 및 복구계획수립 요령」 2.바.(3) 수산생물 등의 입식, 표준사육기준(해상가두리)'),
    ('later_growth_rate', 0.2, '비율', False,
     '기획서 5-4 시연 가정값(나중 가격 = 지금 가격 +20%) [가정], 근거 자료 없음'),
    ('dead_price_no_insurance', 2460, '원/마리', False,
     "넙치(큰고기) 입식 단가 4,920원/마리(해양수산부 고시 제2026-95호) × 지원 50%(「자연재난 구호 및 복구 비용 부담기준 등에 관한 규정」 별표 1 제2호바목2). 성어(30cm·500g 이상)가 죽었을 때 '성어의 1/2값' 적용(피해조사 요령 2.바.(3)). 큰고기 단가를 성어 1/2값으로 읽은 것은 [해석]. 입식·출하 미신고자는 조사대상 제외"),
    ('dead_price_no_insurance_small', 418, '원/마리', False,
     "넙치(작은고기) 입식 단가 836원/마리(해양수산부 고시 제2026-95호) × 지원 50%(별표 1 제2호바목2). 중간어·치어는 '치어값' 적용(피해조사 요령 2.바.(3)). 작은고기 단가를 치어값으로 읽은 것은 [해석]. 입식·출하 미신고자는 조사대상 제외"),
    ('insurance_coverage', 0.9, '비율', True,
     '양식수산물재해보험: 폐사 직전 3개월 지역 수협 평균 위탁판매가의 약 90%를 보상 기준금액으로, 자기부담금(10~40%) 공제(해양수산부 보도설명자료 2026-08-10)'),
    ('deductible_rate_default', 0.2, '비율', False,
     '기획서 5-4 시연 기본값 [가정]. 90%×80%=72%가 2025년 보험 지급 어가의 피해액 대비 약 72%와 같은 수준(해양수산부 보도설명자료 2026-08-10)'),
]

with connect() as c:
    for key, value, unit, ok, source in REFS:
        c.execute(
            """INSERT INTO shipment_refs (ref_key, value, unit, source, verified) VALUES (%s, %s, %s, %s, %s)
               ON CONFLICT (ref_key) DO UPDATE SET value = EXCLUDED.value, unit = EXCLUDED.unit,
                   source = EXCLUDED.source, verified = EXCLUDED.verified""",
            (key, value, unit, source, ok),
        )
    c.execute("DELETE FROM shipment_refs WHERE NOT (ref_key = ANY(%s))", ([r[0] for r in REFS],))

    with open(os.path.join(ROOT, "data", "fish_prices.csv"), encoding="utf-8") as f:
        prices = list(csv.DictReader(f))
    for p in prices:
        c.execute(
            """INSERT INTO fish_prices (month, size_kg, deal_count, price_median, unit, unit_verified, source)
               VALUES (%s, %s, %s, %s, %s, %s, %s)
               ON CONFLICT (month, size_kg) DO UPDATE SET deal_count = EXCLUDED.deal_count,
                   price_median = EXCLUDED.price_median, unit = EXCLUDED.unit,
                   unit_verified = EXCLUDED.unit_verified, source = EXCLUDED.source""",
            (p["month"], p["size_kg"], int(p["deal_count"]), int(p["price_median"]), p["unit"],
             p["unit_verified"] == "True", p["source"]),
        )
    c.commit()
print(f"shipment_refs {len(REFS)}개, fish_prices {len(prices)}개 넣음")
