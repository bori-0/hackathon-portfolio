-- 수질분석결과서 — 수질 검사 결과를 받았을 때 (팀 제안)
-- 담당: backend · 검사기관이 발급하는 서류 → 양식을 만들지 않고 보관 위치와 결과 요약만 적음
CREATE TABLE IF NOT EXISTS rec_water_test (
    water_test_id   BIGSERIAL PRIMARY KEY,
    farm_id         BIGINT NOT NULL,
    test_date       DATE NOT NULL,                  -- 검사일
    target          TEXT,                           -- 수조 번호(또는 사육수·유입수)
    institution     TEXT,                           -- 검사기관
    result_summary  TEXT,                           -- 검사 항목·결과(요약)
    file_location   TEXT,                           -- 파일·사진 보관 위치
    author          TEXT,                           -- 작성자
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
