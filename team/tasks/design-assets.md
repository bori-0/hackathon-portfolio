# 버튼·아이콘 이미지 올리기

- 역할: ui · 단계: 완성 · 완료 확인: `manual`
- 먼저 CLAUDE.md 규칙을 읽고, 이 일에 필요한 입력 파일(project.json, design/, frontend/copy/)을 읽어 줘.

디자인 탭 '버튼·이미지'에서 화면별로 올리면 화면 폴더 assets/ui/에 파일로 들어가 AI가 바로 써요. 파일당 2MB까지.

## 순서

1. 피그마에서 버튼·아이콘 내보내기 (PNG 2x 또는 SVG)
2. 화면별로 올리기 (이름: start-button처럼 영문)
3. 상태(기본·눌림·비활성) 표시


## 끝나면

- `python scripts/check.py` 통과 확인
- 작업 브랜치에 커밋 → PR (편집툴 깃허브 탭 또는 git)
