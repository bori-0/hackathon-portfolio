-- 관리요령 기반 단계별 기본 할 일 (AI 실패 시에도 이 목록을 보여 줌, N-02)
-- 담당: backend
CREATE TABLE IF NOT EXISTS task_templates (
    task_id BIGSERIAL PRIMARY KEY,
    alert_level TEXT NOT NULL,
    title TEXT NOT NULL,
    reason TEXT,
    source TEXT NOT NULL,
    sort_order SMALLINT NOT NULL DEFAULT 0
);
