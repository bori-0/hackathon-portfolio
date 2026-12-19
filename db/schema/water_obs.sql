-- 관측소 수온 (1시간 간격, 국립해양조사원 조위관측소 최신 관측데이터에서 받아 쌓음)
-- 하루 요약·특보 단계는 water_status에 (판정은 코드: backend/water.py)
-- 담당: backend
CREATE TABLE IF NOT EXISTS water_obs (
    obs_id BIGSERIAL PRIMARY KEY,
    station_code TEXT NOT NULL,          -- 예: DT_0010
    station_name TEXT NOT NULL,          -- 예: 서귀포
    observed_at TIMESTAMPTZ NOT NULL,    -- 관측 시각 (한국 시간으로 받음)
    water_temp NUMERIC(4,1),             -- 수온 ℃ (바다, 수조 수온 아님)
    salinity NUMERIC(5,2),               -- 염분 psu
    fetched_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE (station_code, observed_at)
);
CREATE INDEX IF NOT EXISTS water_obs_station_time ON water_obs (station_code, observed_at DESC);
