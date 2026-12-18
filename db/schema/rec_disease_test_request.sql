-- 병성감정의뢰서 (R-10) — 병성감정을 의뢰할 때
-- 담당: backend · 공식 서식: 수산생물병성감정 실시방법에 관한 고시 별지 제1호서식(개정 2023.12.11.)의 신청인 작성 항목
-- 접수번호·접수일자·처리기간은 신청인이 적지 않아 뺌. 제출은 공식 서식으로 한다 (이 표는 초안 자료)
-- 개인정보(신청인 성명·생년월일·주소·전화번호, 양식장 대표자명, 의뢰인 서명)는 저장하지 않는다 → 사람이 공식 서식에 직접 적음
-- 양식장명·주소는 farms에서 가져온다. '주요 임상증상'·'폐사량(기간)'은 폐사일지(rec_mortality)를 참고
CREATE TABLE IF NOT EXISTS rec_disease_test_request (
    request_id          BIGSERIAL PRIMARY KEY,
    farm_id             BIGINT NOT NULL,
    species             TEXT NOT NULL DEFAULT '넙치', -- 품종
    culture_amount      TEXT,                       -- 양식량
    main_symptoms       TEXT,                       -- 주요 임상증상
    sick_amount_period  TEXT,                       -- 발병량(기간)
    dead_amount_period  TEXT,                       -- 폐사량(기간)
    test_items          TEXT[] NOT NULL DEFAULT '{}'  -- 검사의뢰 항목 (사람이 직접 고름)
        CHECK (test_items <@ ARRAY['세균성·곰팡이성', '기생충성', '바이러스성', '기타']::TEXT[]),
    request_date        DATE,                       -- 의뢰일
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
