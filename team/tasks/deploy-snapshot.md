# 공유본 스냅샷을 main에 올리기

- 역할: plan · 단계: 발표 · 완료 확인: `snapshot`
- 먼저 CLAUDE.md 규칙을 읽고, 이 일에 필요한 입력 파일(project.json, design/, frontend/copy/)을 읽어 줘.

기획·디자인·문구·버튼 이미지 최신본(공유 DB)이 GitHub main과 같으면 완료. 배포는 main 코드로 되므로 배포 전에 꼭.

## 순서

1. 깃허브 탭 '공유본 스냅샷 기록'
2. 업로드 → PR → main 병합


## 끝나면

- `python scripts/check.py` 통과 확인
- 작업 브랜치에 커밋 → PR (편집툴 깃허브 탭 또는 git)
