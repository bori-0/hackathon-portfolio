# 요구사항정의서 (MoSCoW)

- 역할: plan · 단계: 준비 · 완료 확인: `spec:requirements`
- 먼저 CLAUDE.md 규칙을 읽고, 이 일에 필요한 입력 파일(project.json, design/, frontend/copy/)을 읽어 줘.

기획 탭 '요구사항·기능정의서'. 사용자·비즈니스 스토리 → 기능·비기능 요구사항, Must는 시연에 꼭 필요한 것만. 엑셀(팀 작업 시트) 가져오기 가능.

## 순서

1. 사용자 스토리 (C-)
2. 기능 요구사항 (R-) · 비기능 (N-)
3. MoSCoW 합의 (갈리면 RICE)


## 끝나면

- `python scripts/check.py` 통과 확인
- 작업 브랜치에 커밋 → PR (편집툴 깃허브 탭 또는 git)
