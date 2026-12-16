-- 날짜별 할 일 완료 체크 (R-02)
-- 담당: backend
CREATE TABLE IF NOT EXISTS task_checks (
    check_id BIGSERIAL PRIMARY KEY,
    farm_id BIGINT NOT NULL,
    task_id BIGINT NOT NULL,
    check_date DATE NOT NULL,
    done BOOLEAN NOT NULL DEFAULT false
);
