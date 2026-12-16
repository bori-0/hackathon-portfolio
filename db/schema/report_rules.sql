-- 신고처·기한·서류 (근거 확인 전에는 verified=false → 화면에 '확인 필요')
-- 담당: backend
CREATE TABLE IF NOT EXISTS report_rules (
    rule_id BIGSERIAL PRIMARY KEY,
    office TEXT NOT NULL,
    deadline_rule TEXT NOT NULL,
    days_after_end INTEGER,
    docs TEXT[],
    source TEXT,
    verified BOOLEAN NOT NULL DEFAULT false
);
