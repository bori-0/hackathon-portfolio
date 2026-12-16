# 자동 검사 통과 (mock 없이)

- 역할: backend · 단계: 발표 · 완료 확인: `manual`
- 먼저 CLAUDE.md 규칙을 읽고, 이 일에 필요한 입력 파일(project.json, design/, frontend/copy/)을 읽어 줘.

python scripts/check.py --strict 가 통과하면 API가 모두 진짜 데이터로 약속을 지키는 상태예요.

## 순서

1. python scripts/check.py --strict 실행
2. 실패한 API는 담당에게 (통합 명령에도 포함)


## 끝나면

- `python scripts/check.py` 통과 확인
- 작업 브랜치에 커밋 → PR (편집툴 깃허브 탭 또는 git)
