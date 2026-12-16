# 표 만들기: farm_records

- 역할: backend · 단계: 준비 · 완료 확인: `file:db/schema/farm_records.sql, table:farm_records`
- 먼저 CLAUDE.md 규칙을 읽고, 이 일에 필요한 입력 파일(project.json, design/, frontend/copy/)을 읽어 줘.

말로 기록·폐사 기록 (확인 후 저장된 것만)

## 순서

1. db/schema/farm_records.sql 확인
2. python -m backend.db_init 로 표 만들기


## 끝나면

- `python scripts/check.py` 통과 확인
- 작업 브랜치에 커밋 → PR (편집툴 깃허브 탭 또는 git)
