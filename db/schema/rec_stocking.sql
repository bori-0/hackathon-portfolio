-- 입식일지 — 입식할 때 (팀 초안 · 공식 서식 아님)
-- 담당: backend · 근거: 입식 신고는 들인 날부터 20일 이내(규정 제9조④)
-- 건강증명서 또는 병성감정 결과통지서 확인(매뉴얼 p.120). 매매전표 등 구입 서류는 함께 보관
CREATE TABLE IF NOT EXISTS rec_stocking (
    stocking_id          BIGSERIAL PRIMARY KEY,
    farm_id              BIGINT NOT NULL,
    stocked_date         DATE NOT NULL,             -- 입식일
    tank_no              TEXT NOT NULL,             -- 수조 번호
    fish_count           INTEGER CHECK (fish_count >= 0),  -- 마릿수
    size                 TEXT,                      -- 크기
    supplier             TEXT,                      -- 구입처
    health_cert_checked  BOOLEAN,                   -- 건강증명서(또는 결과통지서) 확인
    reported_date        DATE,                      -- 신고일 (기한 계산은 코드가 함)
    author               TEXT,                      -- 작성자
    created_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS rec_stocking_farm_date ON rec_stocking (farm_id, stocked_date);
