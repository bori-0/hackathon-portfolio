-- 양식장 기본 정보 (시연은 1곳)
-- 담당: backend
CREATE TABLE IF NOT EXISTS farms (
    farm_id BIGSERIAL PRIMARY KEY,
    farm_name TEXT NOT NULL,
    region TEXT NOT NULL,
    tank_type TEXT
);
