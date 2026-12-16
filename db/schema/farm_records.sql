-- 말로 기록·폐사 기록 (확인 후 저장된 것만)
-- 담당: backend
CREATE TABLE IF NOT EXISTS farm_records (
    record_id BIGSERIAL PRIMARY KEY,
    farm_id BIGINT NOT NULL,
    record_date DATE NOT NULL,
    kind TEXT NOT NULL,
    fish_count INTEGER,
    content TEXT NOT NULL,
    raw_text TEXT
);
