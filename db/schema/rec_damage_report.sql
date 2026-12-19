-- 어업피해신고서 기록표 — 피해가 생겨 신고할 때 (팀 제안 · 신고서 자체가 아니라 신고한 내용을 남기는 기록)
-- 담당: backend · 공식 서식: 어업피해발생신고서(별지 제1호), 지체 없이 읍·면·동장에게 (요령 제6조①)
-- 서식 파일이 없어 칸은 팀이 정함 → 서식을 구한 뒤 맞춰야 함. 재난 종료 후 10일 이내 시장·군수·구청장 신고(규정 제9조③)와의 관계는 정책과 확인 필요
CREATE TABLE IF NOT EXISTS rec_damage_report (
    damage_report_id  BIGSERIAL PRIMARY KEY,
    farm_id           BIGINT NOT NULL,
    reported_date     DATE,                         -- 신고일
    office            TEXT,                         -- 신고처(읍·면·동)
    damage_date       DATE NOT NULL,                -- 피해 발생일
    tank_no           TEXT,                         -- 수조 번호
    damage_count      INTEGER CHECK (damage_count >= 0),  -- 피해 마릿수
    size_class        TEXT CHECK (size_class IN ('작은고기', '큰고기')),  -- 크기
    cause             TEXT,                         -- 피해 원인
    attachments       TEXT,                         -- 첨부(사진·수온 기록 등)
    receipt_confirmed BOOLEAN,                      -- 접수 확인
    author            TEXT,                         -- 작성자
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS rec_damage_report_farm_date ON rec_damage_report (farm_id, damage_date);
