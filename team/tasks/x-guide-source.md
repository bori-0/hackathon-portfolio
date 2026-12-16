# 고수온 관리요령 근거 모으기 (할 일 목록 원문)

- 역할: plan · 단계: 준비 · 완료 확인: `table:task_templates`
- 먼저 CLAUDE.md 규칙을 읽고, 이 일에 필요한 입력 파일(project.json, design/, frontend/copy/)을 읽어 줘.

S-01 '오늘 할 일'과 AI 실패 시 기본 체크 목록(N-02)의 원본이에요. 단계(예비특보·주의보·경보)별로 할 일·이유·출처를 모아 task_templates에 넣어요.

## 순서

1. 수과원·해수부 고수온 대응 양식장 관리요령 원문 확보 (출처 URL·발행일 기록)
2. 단계별 할 일 5~8개씩 표로 정리 (할 일 · 이유 · 출처)
3. docs/spec/ 또는 db 시드 파일로 저장
4. 백엔드가 task_templates에 넣음

## 명령

docs/spec/에 정리된 고수온 관리요령 표를 읽고 task_templates 표에 넣는 시드 SQL(db/schema/seed_task_templates.sql)을 만들어 줘. 출처 칸이 빈 줄은 넣지 말고 목록으로 알려 줘.

## 끝나면

- `python scripts/check.py` 통과 확인
- 작업 브랜치에 커밋 → PR (편집툴 깃허브 탭 또는 git)
