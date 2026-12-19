-- 출하일지 — 출하할 때 (팀 초안 · 공식 서식 아님)
-- 담당: backend · 근거: 출하·판매 신고는 다음 달 5일까지(규정 제9조④)
-- 출하 때 약품 사용 내역과 휴약 만료 기간을 확인해 기록(HACCP 점검기준표). 휴약기간 = 약을 쓴 뒤 출하하지 않고 기다리는 기간
CREATE TABLE IF NOT EXISTS rec_shipment (
    shipment_id          BIGSERIAL PRIMARY KEY,
    farm_id              BIGINT NOT NULL,
    shipped_date         DATE NOT NULL,             -- 출하일
    tank_no              TEXT NOT NULL,             -- 수조 번호
    fish_count           INTEGER CHECK (fish_count >= 0),  -- 마릿수
    weight_kg            NUMERIC(9,1),              -- 중량(kg)
    buyer                TEXT,                      -- 거래처
    withdrawal_checked   BOOLEAN,                   -- 휴약기간 확인
    reported_date        DATE,                      -- 신고일
    author               TEXT,                      -- 작성자
    created_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS rec_shipment_farm_date ON rec_shipment (farm_id, shipped_date);
