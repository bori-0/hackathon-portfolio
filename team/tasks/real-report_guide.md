# API report_guide 진짜 데이터로 바꾸기

- 역할: backend · 단계: 완성 · 완료 확인: `real:report_guide`
- 먼저 CLAUDE.md 규칙을 읽고, 이 일에 필요한 입력 파일(project.json, design/, frontend/copy/)을 읽어 줘.

backend/routes/report_guide.py에서 mock()을 지우고 DB나 계산 결과를 돌려주면 끝나요. 응답 모양은 약속 그대로예요.


## 명령

backend/routes/report_guide.py의 'report_guide' 엔드포인트(GET /api/report-guide)를 진짜 구현으로 바꿔 줘. 다른 API 파일은 건드리지 마.
- 응답 JSON 모양은 project.json api의 id='report_guide' fields와 똑같이 (칸 이름·자료형 바꾸지 않기)
- 데이터는 backend/db.py의 connect()로 PostgreSQL에서 읽기. 필요한 표가 없으면 db/schema/에 SQL부터 제안
- 다 되면 mock 표시(X-Mock 머리글)가 나가지 않게 mock() 호출을 지우기
- 끝나면 python scripts/check.py 를 돌려서 이 API가 통과하는지 확인해 줘

## 끝나면

- `python scripts/check.py` 통과 확인
- 작업 브랜치에 커밋 → PR (편집툴 깃허브 탭 또는 git)
