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

-- 대표 계정 (시연): 연결 약속 예시가 farm_id 1 → 새 DB(자동 검사 포함)에도 늘 있게. 이미 있으면 그대로 둠
INSERT INTO farms (farm_id, farm_name, region, tank_type, is_demo, stats_consent)
VALUES (1, '제주수산', '제주특별자치도 서귀포시 대정읍', '육상 수조식', true, true)
ON CONFLICT (farm_id) DO NOTHING;
SELECT setval(pg_get_serial_sequence('farms', 'farm_id'), GREATEST((SELECT MAX(farm_id) FROM farms), 1));
