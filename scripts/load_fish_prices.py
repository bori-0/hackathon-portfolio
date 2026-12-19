"""해양수산부_일자별위탁판매현황 CSV에서 제주 넙치 크기별 위판가를 fish_prices 표에 넣는다 (F-03).

    python scripts/load_fish_prices.py ~/Downloads/해양수산부_일자별위탁판매현황_20261130.csv

- 고르는 줄: 제주어류양식수협(516) · 넙치(612101) · 육상양식어업
- 제주어류양식수협 줄은 칸 뜻이 이름과 다르다: '위판수량' = 한 마리 크기(kg), '위판단가' = kg당 단가로 추정
  ('위판단가(1킬로그램)' 칸은 단가÷중량으로 계산된 값이라 쓰지 않는다)
- 크기(0.1kg)마다 거래 건수와 단가 중앙값을 넣는다. 같은 달·크기는 고쳐 쓴다(upsert)
- 원본 CSV는 저장소에 넣지 않는다 (94MB)
"""
import csv
import os
import statistics
import sys
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from dotenv import load_dotenv  # noqa: E402

load_dotenv(os.path.join(ROOT, ".env"))
from backend.db import connect  # noqa: E402

COOP, SPECIES, BIZ = "516", "612101", "육상양식어업"
SOURCE = "해양수산부_일자별위탁판매현황 · 제주어류양식수협 넙치 육상양식 위판가 ({month})"


def main(path: str) -> None:
    groups = defaultdict(list)  # (달, 크기) → 단가 목록
    with open(path, encoding="cp949", errors="replace", newline="") as f:
        rows = csv.reader(f)
        next(rows)  # 머리줄
        for r in rows:
            if r[1] != COOP or r[5] != SPECIES or r[9] != BIZ:
                continue
            try:
                size = round(float(r[10]), 1)
                price = float(r[12])
            except ValueError:
                continue
            if size <= 0 or price <= 0:
                continue
            groups[(r[0][:7] + "-01", size)].append(price)

    if not groups:
        print("제주 넙치 줄을 찾지 못했어요. 파일과 인코딩을 확인해 주세요")
        return
    with connect() as c:
        for (month, size), prices in sorted(groups.items()):
            c.execute(
                """INSERT INTO fish_prices (month, size_kg, deal_count, price_median, unit, unit_verified, source)
                   VALUES (%s, %s, %s, %s, '원/kg', true, %s)
                   ON CONFLICT (month, size_kg) DO UPDATE SET deal_count = EXCLUDED.deal_count,
                       price_median = EXCLUDED.price_median, unit_verified = EXCLUDED.unit_verified, source = EXCLUDED.source""",
                (month, size, len(prices), round(statistics.median(prices)), SOURCE.format(month=month[:7])),
            )
    months = sorted({m for m, _ in groups})
    print(f"넣은 줄: {len(groups)} (달: {', '.join(m[:7] for m in months)}, 거래 {sum(len(v) for v in groups.values())}건)")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("사용법: python scripts/load_fish_prices.py <CSV 경로>")
    main(sys.argv[1])
