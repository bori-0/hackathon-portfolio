# AI 첫 답 받기 (mock 말고 진짜)

- 역할: ai · 단계: 첫 연결 · 완료 확인: `env:AI_API_KEY, real:record_draft`
- 먼저 CLAUDE.md 규칙을 읽고, 이 일에 필요한 입력 파일(project.json, design/, frontend/copy/)을 읽어 줘.

키가 없으면 서비스가 mock 답을 줘요. .env에 AI 키를 넣고 서비스 백엔드를 다시 켜면 진짜 답이 와요.



## 끝나면

- `python scripts/check.py` 통과 확인
- 작업 브랜치에 커밋 → PR (편집툴 깃허브 탭 또는 git)
