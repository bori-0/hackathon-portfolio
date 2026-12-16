# 신고 기한·서류 근거 확인

- 역할: plan · 단계: 준비 · 완료 확인: `manual`
- 먼저 CLAUDE.md 규칙을 읽고, 이 일에 필요한 입력 파일(project.json, design/, frontend/copy/)을 읽어 줘.

기획안의 '읍·면·동 신고(지체 없이), 시 신고(재난 종료 후 10일 이내)'와 필요 서류는 아직 근거(법령·조례·지침)가 확인되지 않았어요. 확인 전까지 report_rules.verified=false로 두고 화면에 '확인 필요'를 띄워요.

## 순서

1. 근거 문서(법령·지침·제주시 안내) 찾기
2. 신고처별 기한·서류를 report_rules 표 모양으로 정리
3. 근거 확인된 줄만 verified=true
4. 출처를 source 칸에 기록


## 끝나면

- `python scripts/check.py` 통과 확인
- 작업 브랜치에 커밋 → PR (편집툴 깃허브 탭 또는 git)
