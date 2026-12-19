-- 사육관리일지 — 매일, 수조별 (팀 초안 · 공식 서식 아님)
-- 담당: backend · 근거: 국립수산과학원 「넙치 양식기술 매뉴얼」 p.124(수온·용존산소·물 색·탁도·태풍·호우·적조),
-- p.126(폐사어 반출 기록). 날짜·수조 번호·작성자 칸은 팀이 정함. 사료 급이량·환수량·사육 마릿수는 검토 중(제안)
CREATE TABLE IF NOT EXISTS rec_daily_care (
    care_id           BIGSERIAL PRIMARY KEY,
    farm_id           BIGINT NOT NULL,
    record_date       DATE NOT NULL,                -- 날짜
    tank_no           TEXT NOT NULL,                -- 수조 번호
    water_temp        NUMERIC(4,1),                 -- 수온(℃)
    dissolved_oxygen  NUMERIC(5,2),                 -- 용존산소(mg/L)
    water_color       TEXT,                         -- 물 색·탁도
    special_note      TEXT,                         -- 특이사항(태풍·호우·적조)
    dead_removed      TEXT,                         -- 폐사어 반출 (p.126)
    author            TEXT,                         -- 작성자
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS rec_daily_care_farm_date ON rec_daily_care (farm_id, record_date, tank_no);
