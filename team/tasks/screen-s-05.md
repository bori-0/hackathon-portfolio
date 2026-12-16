# 화면 완성: 말로 기록

- 역할: ui · 단계: 완성 · 완료 확인: `manual`
- 먼저 CLAUDE.md 규칙을 읽고, 이 일에 필요한 입력 파일(project.json, design/, frontend/copy/)을 읽어 줘.

입력하고 초안 확인 후 저장. AI 실패 시 직접 입력

## 순서

1. 시안대로 배치
2. API 데이터 연결 (로딩·빈 값·오류 표시 포함)
3. 휴대폰 크기에서 확인
4. 디자인 담당 확인

## 명령

frontend/의 '말로 기록' 화면(/s-05)을 완성해 줘. 설명: 입력하고 초안 확인 후 저장. AI 실패 시 직접 입력
- 쓰는 API: record_draft, record_save — 응답 모양은 project.json api fields 그대로
- 색·글꼴은 디자인 토큰(frontend/tokens.css) 변수만 쓰기
- 로딩 중, 데이터 없음, 오류 상태를 각각 보여 주기

## 끝나면

- `python scripts/check.py` 통과 확인
- 작업 브랜치에 커밋 → PR (편집툴 깃허브 탭 또는 git)
