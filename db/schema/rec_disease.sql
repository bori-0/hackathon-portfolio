-- 어병관리대장 — 병이 의심될 때만 (팀 초안 · 공식 서식 아님)
-- 담당: backend · 근거: 매뉴얼 p.121(진단·조치·환경 기록), p.122(병어 선별·격리·도구 소독·기록 보관)
-- 진단 결과·진단자는 수산질병관리사 등 전문가 진단을 옮겨 적는다 (서비스·AI가 진단하지 않음, R-15)
-- 전염병이 의심되면 시장·군수·구청장에게 신고 (p.121)
CREATE TABLE IF NOT EXISTS rec_disease (
    disease_id     BIGSERIAL PRIMARY KEY,
    farm_id        BIGINT NOT NULL,
    onset_date     DATE NOT NULL,                   -- 발생일
    tank_no        TEXT NOT NULL,                   -- 수조 번호
    symptom        TEXT,                            -- 증상
    diagnosis      TEXT,                            -- 진단 결과 (전문가 진단을 옮겨 적음)
    diagnosed_by   TEXT,                            -- 진단자
    environment    TEXT,                            -- 당시 환경(수온 등)
    action         TEXT,                            -- 조치(격리·소독)
    progress       TEXT,                            -- 경과
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS rec_disease_farm_date ON rec_disease (farm_id, onset_date);
