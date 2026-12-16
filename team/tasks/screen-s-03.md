# 화면 완성: 결정 카드

- 역할: ui · 단계: 완성 · 완료 확인: `manual`
- 먼저 CLAUDE.md 규칙을 읽고, 이 일에 필요한 입력 파일(project.json, design/, frontend/copy/)을 읽어 줘.

두 선택의 손익 기준 비교. 확인 필요 값은 '확인 필요'로 표시

## 순서

1. 시안대로 배치
2. API 데이터 연결 (로딩·빈 값·오류 표시 포함)
3. 휴대폰 크기에서 확인
4. 디자인 담당 확인

## 명령

frontend/의 '결정 카드' 화면(/s-03)을 완성해 줘. 설명: 두 선택의 손익 기준 비교. 확인 필요 값은 '확인 필요'로 표시
- 쓰는 API: shipment — 응답 모양은 project.json api fields 그대로
- 색·글꼴은 디자인 토큰(frontend/tokens.css) 변수만 쓰기
- 로딩 중, 데이터 없음, 오류 상태를 각각 보여 주기

## 끝나면

- `python scripts/check.py` 통과 확인
- 작업 브랜치에 커밋 → PR (편집툴 깃허브 탭 또는 git)
