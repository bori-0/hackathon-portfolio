-- 해역별 수온·특보 단계 (출처 표시 필수, N-01)
-- 담당: backend
CREATE TABLE IF NOT EXISTS water_status (
    status_id BIGSERIAL PRIMARY KEY,
    region TEXT NOT NULL,
    measured_date DATE NOT NULL,
    water_temp NUMERIC(4,1),
    alert_level TEXT NOT NULL,
    source TEXT NOT NULL
);
-- 해역(관측소)·날짜별 한 줄 (여러 서버가 동시에 받아도 겹치지 않게)
CREATE UNIQUE INDEX IF NOT EXISTS water_status_region_date ON water_status (region, measured_date);
