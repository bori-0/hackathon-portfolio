-- 양식장 기본 정보 (시연은 1곳)
-- 담당: backend
CREATE TABLE IF NOT EXISTS farms (
    farm_id BIGSERIAL PRIMARY KEY,
    farm_name TEXT NOT NULL,
    region TEXT NOT NULL,
    tank_type TEXT
);

-- 시연용 가상 어가 표시 (2026-12-19). true면 실제 통계에 넣지 않고, 관리자 화면은 '시연용 가상 데이터'로 보여 줌
ALTER TABLE farms ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT false;
-- 통계 제공 동의 (매핑 문서 ⑪). null = 아직 안 물어봄, false = 동의 안 함. 기관 통계는 true인 어가만 센다
ALTER TABLE farms ADD COLUMN IF NOT EXISTS stats_consent BOOLEAN;
