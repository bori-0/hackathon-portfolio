-- 양어현황판 = 수조 정보 — 수조 현황이 바뀔 때(입식·출하·폐사 뒤) (팀 제안 · 공식 서식 없음)
-- 담당: backend · 칸은 기능 문서의 '수조 정보'(수조 번호, 현재 마릿수, 평균 무게, 입식일) 기준. S-11 처음 설정에서 넣음
-- 지금은 직접 적고, 나중에는 입식·출하·폐사·사육관리일지 값으로 자동 표시하는 것이 목표
CREATE TABLE IF NOT EXISTS tanks (
    tank_id            BIGSERIAL PRIMARY KEY,
    farm_id            BIGINT NOT NULL,
    tank_no            TEXT NOT NULL,               -- 수조 번호
    species            TEXT NOT NULL DEFAULT '넙치', -- 품종
    current_count      INTEGER CHECK (current_count >= 0),  -- 현재 마릿수
    avg_weight_g       NUMERIC(7,1),                -- 평균 무게(g)
    stocked_date       DATE,                        -- 입식일
    recent_water_temp  NUMERIC(4,1),                -- 최근 수온(℃)
    recent_dead_count  INTEGER CHECK (recent_dead_count >= 0),  -- 최근 폐사 마릿수
    updated_date       DATE,                        -- 갱신일
    UNIQUE (farm_id, tank_no)
);
