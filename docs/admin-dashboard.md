# 관리자 대시보드 — 만들 때 참고

> 담당: 정사무엘 · 단계: IA 초안 화면 + 수온 API 완료 (feat/admin-dashboard), 나머지 통계는 필수 기능 뒤
> 관리자 대시보드 = **기관·운영진이 보는 통계 화면. 어민은 보지 않아요.**

## 어민 화면과 나누는 기준

| | 어민 화면 (S-01 홈) | 관리자 대시보드 |
|---|---|---|
| 수온 | 양식장 주소 기준 **관할 관측소 1곳**만 | **관측소 전체** (제주·서귀포·성산포·모슬포·추자도) |
| 특보 단계 | 내 관할 단계와 시작일 | 관측소별 단계·시작일, 날짜별 추이 |
| 그 밖 | 오늘 할 일·기록·신고 안내 | 통계 (폐사 집계 등, 아래 '기관 통계 매핑' 문서) |
| API | `GET /api/status` (이미 있음) | `GET /api/admin/water` (수온, 완료) · 통계 API는 남음 |

## 지금 된 것

- 화면: `frontend/admin/` (어민 앱과 따로, 링크 없음) → 개발 중 http://localhost:5500/admin/
  - M-01 전체 현황 · M-02 수온·특보 · M-03~M-07 기관별 통계(①~⑤) · M-08 데이터 동의·품질 · M-09 운영 설정 · M-10 데이터 내보내기 (관리자 화면 ID는 M-, A-는 기획의 시작 흐름 화면이라 겹치지 않게 · 기획 확정 필요)
  - 문구·구조는 `frontend/admin/ia.json` (초안이라 여기, 확정되면 `frontend/copy/`로 옮기기 — 디자인과)
  - 지표마다 데이터 상태(✓ 바로 / △ 계산 / ✕ 칸 없음)와 쓰는 표, 부족한 정보 번호
- API: `backend/routes/admin_water.py`
  - `GET /api/admin/water` → `{stations: [{station_code, station_name, water_temp, alert_level, alert_since, checked_at, lat, lon, farm_count}], source, checked_at}`
  - `GET /api/admin/water/history?station_code=DT_0010&days=30` → `{station_code, station_name, days: [{date, water_temp, alert_level}], source}`
  - 시안 단계: `ADMIN_PIN`이 비어 있으면 **PIN 없이 열림** (지금은 공개 관측값만). 넣으면 머리글 `X-Admin-Pin`이 같아야 함(틀리면 401), 화면에 PIN 칸이 나타남 (sessionStorage에만 둠)
  - `GET /api/admin/water/export?kind=stations|daily|hourly&station_code=all|DT_xxxx&days=30&format=csv|json` → 내려받기 파일
    - CSV는 UTF-8 BOM(엑셀에서 한글 그대로), 열 이름 한글 · JSON은 `{kind, station_code, days, exported_at, columns{키: 한글 이름}, rows}`
    - daily 최대 365일, hourly(받은 그대로 수온·염분) 최대 31일 · 모든 줄에 출처 칸 · 특보 단계 열 이름에 '앱 계산'
    - 관할 어가 수가 3곳 미만이면 '3 미만'으로 숨김 (화면보다 엄격하게)
  - ⚠ 어가 기록 통계(폐사·신고 등)를 붙이기 전에 반드시 `ADMIN_PIN` 켜기
  - PIN이 없거나 연결이 안 되면 화면은 2026-12-18 스냅샷을 '연결 안 됨' 표시와 함께 보여 줌

- 내보내기 버튼: M-02 달력·관측소 표·추이, M-10 모아 보기. 연결 전 지표(M-03~M-07)는 '연결 후 내보내기'로 꺼 둠
  - 어가 기록 통계 내보내기를 열 때 지킬 것: 동의 어가만 · 권역·주 단위로 묶은 뒤 · 개인정보 열 없음 · PIN 켜기 · 누가 언제 받았는지 기록

- 통계 API: `backend/routes/admin_stats.py` — `GET /api/admin/stats?data=demo|real`
  - 권역(관할 관측소)·주(2026-06-22 월요일부터 14주)·월로만 묶어서 돌려줌. 어가 이름·번호 없음
  - 통계 동의(`farms.stats_consent = true`) 어가만 셈, 권역에 3곳 미만이면 그 권역 값은 `null` + 숨김
  - `data=demo`: 시연용 가상 어가(`farms.is_demo`)만. `data=real`은 `ADMIN_PIN`이 있어야 열림(없으면 403)
  - 값이 있는 도식: M-03 폐사 추이·신고 진행 · M-04 신고 단계 · M-05 수조−바다·수온 구간별 폐사율·할 일 이행 · M-06 증상 칸 그림·종류 · M-07 들어옴/나감·월말 보유·기록 채움 · M-08 동의·작은 집단 숨김
  - 칸이 없는 지표(조기 출하 사유·재난 종료일·피해율·특약·수협 접수일·진단 권유)는 그대로 '모양 견본'
- 시연 데이터 만들기: `python -m backend.demo_seed --water` → `python -m backend.demo_seed` (README '시연용 가상 데이터')

## 만들 때 할 일 (남은 것)

1. **화면 등록**: 기획에 화면 ID를 받아 `project.json` screens에 추가 (어민 화면 S-01~S-11과 따로)
2. **연결 약속 추가** (`project.json` api — 기획 파일이라 PR로 요청). 수온 API는 위 모양으로 만들어 둠:
   ```
   GET /api/admin/water
   stations: [{ station_code, station_name, water_temp, alert_level, alert_since, checked_at, lat, lon, farm_count }]
   source: str   (국립해양조사원 조위관측소 — 출처 표시 N-01)
   checked_at: datetime
   ```
   - 날짜별 추이가 필요하면 `GET /api/admin/water/history?station_code=&days=` (water_status 날짜별 줄)
3. **접근 제한**: 어민 앱에서 열리면 안 됨
   - ✅ 수온 API는 `ADMIN_PIN` 머리글 확인 완료. 다른 관리자 API도 같은 방식으로. 어민 앱 코드에 관리자 주소·키를 넣지 않기
   - 배포 때는 운영진만 아는 긴 PIN, 여러 번 틀리면 막기(아직 없음)
   - 개인정보(사업자번호·주소·이름)는 화면에 그대로 보이지 않게, 작은 집단(어가 수가 적은 지역)은 숨기기 — 기관 통계 문서의 '정해야 할 것' 참고
4. **새 파일로**: `backend/routes/admin_water.py` (공용 파일 `backend/main.py`·`routes/__init__.py` 고치지 않기)

## 이미 있는 재료 (feat/water-status)

- `water_obs`: 관측소별 1시간 간격 수온·염분 (1시간마다 쌓임)
- `water_status`: 관측소(region=관측소 이름)·날짜별 하루 최고 수온과 판정된 단계 (`region, measured_date` 한 줄)
  - ⚠ `source`가 '시연용 예시 값'인 줄(region '제주 연안')은 실측이 아님 → 통계에서 빼기
- `backend/water.py`: `STATIONS`(코드·이름), `judge_days()`·`level_since()`(판정), 응답의 위경도는 API `lat`·`lot`
- `farm_count`: `farms` 주소 → `station_for()`로 관할 관측소를 묶어서 세기 (주소 칸은 아직 없음, 아래)

## 먼저 정해져야 하는 것

- 가입 구조: 사업자등록번호로 양식장 확인 → 주소로 관할 관측소 (사업자번호 조회로는 주소·업종이 안 나와서 주소는 따로 받아야 함 — 기획 결정)
- `farms`에 주소(읍·면) 칸 추가, 관할 관측소 기준은 2026-12-19 확정 (읍·면 이름, backend/water.py) · 특보 해역 칸은 기획 구역표 대조 뒤
- 하루 수온을 최고/평균 중 무엇으로 볼지, 특보 해제 기준 (확인 필요)

## 관련 문서

- 기관 통계 대시보드 데이터 매핑과 어민 화면 수집 제안: https://claude.ai/artifact/6N84oquZkzaMmDtBb358GS
- 수온 받기 안내: README '바다 수온 받기'
