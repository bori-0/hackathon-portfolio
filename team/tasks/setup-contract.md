# 연결 약속(API) 확정

- 역할: backend · 단계: 준비 · 완료 확인: `manual`
- 먼저 CLAUDE.md 규칙을 읽고, 이 일에 필요한 입력 파일(project.json, design/, frontend/copy/)을 읽어 줘.

화면과 백엔드가 주고받을 API 주소와 JSON 모양을 먼저 정해요. 정해지면 스텁(mock)이 그 모양대로 바로 응답해서 프론트가 기다리지 않아도 돼요.

## 순서

1. 백엔드 탭 '연결 약속(API)'에서 목록 같이 보기
2. 빠진 API·칸은 project.json api에 추가 (PR)
3. 프론트·백엔드 담당이 둘 다 OK

## 명령

project.json의 api 목록과 screens를 보고, 화면에 필요한데 빠진 API나 응답 칸이 있는지 표로 정리해 줘. 추가가 필요하면 project.json api 항목 모양(fields: [경로, 자료형, 필수, 설명])으로 제안만 하고 파일은 고치지 마.

## 끝나면

- `python scripts/check.py` 통과 확인
- 작업 브랜치에 커밋 → PR (편집툴 깃허브 탭 또는 git)
