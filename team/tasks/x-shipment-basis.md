# 출하 손익 기준 정하기 (계산식·입력값·숫자 출처)

- 역할: plan · 단계: 준비 · 완료 확인: `manual`
- 먼저 CLAUDE.md 규칙을 읽고, 이 일에 필요한 입력 파일(project.json, design/, frontend/copy/)을 읽어 줘.

S-03 결정 카드의 계산식과 숫자는 기획안에 아직 없어요. 무엇을 비교할지(예: 지금 시세 × 무게 vs 더 키울 때 예상 무게·폐사 위험·사료비)와 각 숫자의 출처를 정해야 백엔드가 계산을 만들 수 있어요. 근거 없는 값은 needs_check=true.

## 순서

1. 비교 항목 정하기 (팀 결정)
2. S-02 입력 칸 확정 (마릿수, 무게 외 필요한 값)
3. 숫자별 출처 정하기 — 없으면 '확인 필요'
4. project.json shipment API body·fields 수정 PR


## 끝나면

- `python scripts/check.py` 통과 확인
- 작업 브랜치에 커밋 → PR (편집툴 깃허브 탭 또는 git)
