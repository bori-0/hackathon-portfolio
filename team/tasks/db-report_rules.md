# 표 만들기: report_rules

- 역할: backend · 단계: 준비 · 완료 확인: `file:db/schema/report_rules.sql, table:report_rules`
- 먼저 CLAUDE.md 규칙을 읽고, 이 일에 필요한 입력 파일(project.json, design/, frontend/copy/)을 읽어 줘.

신고처·기한·서류 (근거 확인 전에는 verified=false → 화면에 '확인 필요')

## 순서

1. db/schema/report_rules.sql 확인
2. python -m backend.db_init 로 표 만들기


## 끝나면

- `python scripts/check.py` 통과 확인
- 작업 브랜치에 커밋 → PR (편집툴 깃허브 탭 또는 git)
