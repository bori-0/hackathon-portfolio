-- 제주 넙치 위판가 요약 (출하 판단 F-03의 '지금 가격', N-01)
-- 담당: backend · 원자료: 해양수산부_일자별위탁판매현황 (공공데이터포털, 월 1회)
-- 넣기: python scripts/load_fish_prices.py <CSV 경로>
-- unit_verified=false면 화면에 '확인 필요'. 위판단가는 kg당: KMI 수산관측 2026년 11월호 4쪽 제주 크기별 산지가격(원/kg, 자료 제주어류양식수협)과
--   같은 크기 단가가 1% 안팎으로 맞아 확인함 (예: 1.0kg 24,302원/kg vs 위판 2026-11 24,497원/kg)
CREATE TABLE IF NOT EXISTS fish_prices (
    month DATE NOT NULL,              -- 기준 달 (그 달 1일)
    size_kg NUMERIC(3,1) NOT NULL,    -- 한 마리 크기 (0.1kg 단위)
    deal_count INTEGER NOT NULL,      -- 거래 건수
    price_median INTEGER NOT NULL,    -- 단가 중앙값
    unit TEXT NOT NULL,               -- '원/kg'
    unit_verified BOOLEAN NOT NULL DEFAULT false,
    source TEXT NOT NULL,
    PRIMARY KEY (month, size_kg)
);
