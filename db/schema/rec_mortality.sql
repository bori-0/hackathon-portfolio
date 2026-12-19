-- 폐사일지 — 폐사가 생길 때 (기록물 예시 양식 11종, 팀 초안 · 공식 서식 아님)
-- 담당: backend · 근거: 날짜·수조 번호·폐사 마릿수·크기는 필수, 수조 번호는 양식장 HACCP 점검기준표
-- 증상은 본 대로 적고 병명은 판정하지 않는다. 큰고기·작은고기 구분 기준은 확인 필요
-- 병성감정의뢰서 '주요 임상증상'·'폐사량(기간)', 어업피해신고서 작성에 참고
CREATE TABLE IF NOT EXISTS rec_mortality (
    mortality_id     BIGSERIAL PRIMARY KEY,
    farm_id          BIGINT NOT NULL,
    record_date      DATE NOT NULL,                 -- 날짜 (필수)
    tank_no          TEXT NOT NULL,                 -- 수조 번호 (필수)
    dead_count       INTEGER NOT NULL CHECK (dead_count >= 0),  -- 폐사 마릿수 (필수)
    size_class       TEXT CHECK (size_class IN ('작은고기', '큰고기')),  -- 크기 (필수, 구분 기준 확인 전이라 비울 수 있음 → '확인 필요')
    symptom_note     TEXT,                          -- 증상 메모 (본 대로, 병명 판정 안 함)
    action           TEXT,                          -- 조치
    water_temp       NUMERIC(4,1),                  -- 수온(℃)
    author           TEXT,                          -- 작성자
    voice_record_id  BIGINT,                        -- 말로 기록(farm_records)에서 왔으면 그 번호
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS rec_mortality_farm_date ON rec_mortality (farm_id, record_date);
