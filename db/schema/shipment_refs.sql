-- 출하 판단(F-03) 계산 기준값과 출처 (N-01). verified=false거나 value가 NULL이면 화면에 '확인 필요'
-- 담당: backend
-- ref_key (기획서 5-4 기준):
--   ship_size_kg(출하 크기, kg) · adult_weight_kg(넙치 성어 기준, kg) · later_growth_rate(나중 가격 상승률, 시연 가정)
--   dead_price_no_insurance(특약 없음·성어: 큰고기 단가 × 50%) · dead_price_no_insurance_small(특약 없음·치어: 치어 단가 × 50%)
--   insurance_coverage(특약 있음: 위판가 대비 보상 기준 비율) · deductible_rate_default(자기부담률 기본값, 시연 가정)
--   now_price(위판가가 없을 때 쓰는 지금 가격)
-- unit: 가격은 '원/마리' 또는 '원/kg'(원/kg이면 코드가 평균 무게를 곱해 마리당으로 바꾼다), 무게는 'kg', 비율은 '비율'
CREATE TABLE IF NOT EXISTS shipment_refs (
    ref_key TEXT PRIMARY KEY,
    value NUMERIC,
    unit TEXT NOT NULL,
    source TEXT,
    verified BOOLEAN NOT NULL DEFAULT false
);
