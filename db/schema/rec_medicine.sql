-- 약품관리대장 — 약품·소독제를 쓸 때 (팀 초안 · 공식 서식 아님)
-- 담당: backend · 근거: 매뉴얼 p.125, 양식장 HACCP 점검기준표(별지 제2호서식)
-- 약품명·사용량·휴약 만료일은 처방 내용을 옮겨 적는다. 추천이나 계산은 하지 않음 (R-15)
CREATE TABLE IF NOT EXISTS rec_medicine (
    medicine_id         BIGSERIAL PRIMARY KEY,
    farm_id             BIGINT NOT NULL,
    used_date           DATE NOT NULL,              -- 사용일
    tank_no             TEXT NOT NULL,              -- 수조 번호
    medicine_name       TEXT NOT NULL,              -- 약품·소독제명
    amount              TEXT,                       -- 사용량 (단위가 제각각이라 처방 그대로 글로)
    purpose             TEXT,                       -- 목적
    prescriber          TEXT,                       -- 처방자
    withdrawal_end_date DATE,                       -- 휴약 만료일 (처방대로 옮겨 적음, 계산 안 함)
    author              TEXT,                       -- 작성자
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS rec_medicine_farm_date ON rec_medicine (farm_id, used_date);
