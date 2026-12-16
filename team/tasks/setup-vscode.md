# VS Code 연동

- 역할: plan · 단계: 초기 세팅 · 완료 확인: `file:.vscode/settings.json, vscode:claude`
- 먼저 CLAUDE.md 규칙을 읽고, 이 일에 필요한 입력 파일(project.json, design/, frontend/copy/)을 읽어 줘.

VS Code에 Python·Claude Code 확장을 설치하고 이 폴더를 열어요. 편집툴의 'Claude Code에 붙여넣기'가 이 VS Code로 명령을 넣어요.

## 순서

1. VS Code 설치
2. 확장: Python, Claude Code (폴더를 열면 추천 확장으로 떠요)
3. [VS Code로 열기] → 오른쪽 아래 'venv' Python 선택
4. Claude Code 확장 로그인


## 끝나면

- `python scripts/check.py` 통과 확인
- 작업 브랜치에 커밋 → PR (편집툴 깃허브 탭 또는 git)
