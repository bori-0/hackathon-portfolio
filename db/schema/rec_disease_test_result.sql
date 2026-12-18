-- 결과통지서 — 병성감정 결과를 받았을 때 (팀 제안)
-- 담당: backend · 병성감정 실시기관이 발급하는 서류 → 양식을 만들지 않고 보관 위치와 결과 요약만 적음
-- 입식 때 건강증명서 또는 결과통지서를 확인하는 것과 이어짐 (매뉴얼 p.120)
CREATE TABLE IF NOT EXISTS rec_disease_test_result (
    result_id       BIGSERIAL PRIMARY KEY,
    farm_id         BIGINT NOT NULL,
    received_date   DATE NOT NULL,                  -- 수령일
    tank_no         TEXT,                           -- 수조 번호
    institution     TEXT,                           -- 감정기관
    result_summary  TEXT,                           -- 감정 결과(요약) — 받은 서류를 옮겨 적음
    file_location   TEXT,                           -- 파일·사진 보관 위치
    request_id      BIGINT,                         -- 의뢰서(rec_disease_test_request)와 이을 때
    author          TEXT,                           -- 작성자
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
