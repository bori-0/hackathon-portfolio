# 표 만들기: task_templates

- 역할: backend · 단계: 준비 · 완료 확인: `file:db/schema/task_templates.sql, table:task_templates`
- 먼저 CLAUDE.md 규칙을 읽고, 이 일에 필요한 입력 파일(project.json, design/, frontend/copy/)을 읽어 줘.

관리요령 기반 단계별 기본 할 일 (AI 실패 시에도 이 목록을 보여 줌, N-02)

## 순서

1. db/schema/task_templates.sql 확인
2. python -m backend.db_init 로 표 만들기


## 끝나면

- `python scripts/check.py` 통과 확인
- 작업 브랜치에 커밋 → PR (편집툴 깃허브 탭 또는 git)
