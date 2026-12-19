# 광어해

제주 광어 양식 어가가 고수온 피해를 최소화하기 위해 오늘 해야 할 일을 도와주는 서비스

| 주소 | 무엇 |
|---|---|
| http://localhost:8100 | **팀 편집툴** — 홈(대시보드·체크리스트), 역할 탭(기획, 디자인·앱, 백엔드, AI), 깃허브, 설정 |
| http://localhost:8010/docs | 서비스 API 문서 (Swagger) |
| http://localhost:5500 | 화면 |

## 가장 빠르게 켜기

Windows는 `start.bat` 더블클릭, macOS는 `bash start.sh`. 가상환경·패키지·.env를 준비하고 편집툴·서비스·화면을 한 번에 켜요.
DB(DATABASE_URL)가 없어도 '혼자 모드'로 켜져요 (내 폴더에만 저장). 공유 DB 주소를 넣으면 기획·디자인·체크가 팀원과 실시간으로 맞춰져요.

## 구조 한눈에

```
각자 노트북: 편집툴(:8100) + 서비스(:8010) + 내 폴더(VS Code·Claude Code)
                 │ 기획·디자인·체크·피드백 (실시간)
                 ▼
          클라우드 PostgreSQL (Supabase 무료) ← 팀 공유 원본
GitHub = 코드 + 최종 저장소 · 심사용 주소 = GitHub main을 배포 (아래 '배포')
```

- **실시간 공유**: 기획(docs/spec)·화면 목록(project.json)·디자인(design/)·문구(copy)·버튼 이미지·컴포넌트 목록·토큰·AI 프롬프트는
  편집툴이 공유 DB와 1~2초마다 맞춰요. 누가 고치든 모두의 화면과 **내 폴더 파일**이 바로 바뀌어서 내 AI가 git 없이 최신 기획을 읽어요.
- **코드**(화면·API·컴포넌트 코드)는 지금처럼 브랜치 → 기록 → PR로 GitHub에서 모아요.
- 공유 파일은 깃허브 탭에서 '공유본 스냅샷 기록'으로 main에 한 번씩 올려요 (배포 전에 꼭).

## 처음 한 번 (팀에서 한 명)

1. **공유 DB 만들기 (Supabase 무료)**: supabase.com → New project → DB 비밀번호 정하기
2. 프로젝트 화면 위쪽 **Connect** → **Session pooler** 주소 복사
   (학교·행사장 와이파이는 대부분 IPv4라 'Direct connection' 대신 이것. 배포 서버에는 'Transaction pooler'도 돼요)
3. 팀원에게 주소를 **비공개로** 전달 (단톡방 공지·깃허브에 올리지 않기)
4. 내 노트북에서 아래 '각자 노트북' 순서 → `python -m backend.db_init`로 표 만들기

> 무료 프로젝트는 1주일 동안 쓰지 않으면 잠들어요. 행사 전날 Supabase 대시보드에서 **Resume**을 눌러 두세요.
> 인터넷이 안 되는 곳이면: 한 노트북에 Docker로 PostgreSQL을 띄우고 (`docker run -d --name hackdb -e POSTGRES_PASSWORD=<비밀번호> -p 5432:5432 postgres:16`)
> 그 노트북 IP로 접속해요. 같은 와이파이에서 서로 안 보이면(기기 격리) Tailscale 같은 사설망을 써요.

```powershell
python -m backend.db_init               # 1) db/schema/*.sql로 표 만들기
python scripts/seed_task_templates.py   # 2) 할 일 체크 기본 목록 (F-02, 고수온 양식장 관리요령 2025)
python scripts/seed_report_rules.py     # 3) 신고 안내 규칙 (F-05, 근거 조문은 docs/refs/)
python scripts/seed_shipment_refs.py    # 4) 출하 결정 기준값·제주 넙치 위판가 (F-03, 출처는 표 안 source 칸)
```

- **이 순서대로** 돌려요. 2·3이 빠지면 할 일 체크 API(task_check)는 404, 신고 안내 API는 503 '신고 안내 규칙이 아직 없어요'가 나와요.
- 2·3은 여러 번 돌려도 같은 결과예요 (같은 번호는 덮어쓰고, 목록에서 빠진 번호만 지움).
- **공유 DB에는 이미 들어 있어요** → 새 DB(시연용·Docker 등)를 만들었을 때만 한 명이 돌려요. 자동 검사(GitHub Actions)도 같은 순서로 돌려요.

### 제주어사전 넣기 (말로 기록 제주어 풀이)

말로 기록(F-04) 초안 AI는 `jeju_words` 표(개정증보 제주어사전, 2009)에서 제주어 낱말 풀이를 찾아요 (`backend/jeju_glossary.py`).
**공유 DB에는 이미 들어 있어요** → 팀원은 할 일 없음. 새 DB(시연용 등)를 만들었을 때만 한 명이 돌려요.

```powershell
pip install -r requirements.txt                              # pypdf · hypua2jamo (PDF 옛한글 읽기)
python scripts/parse_jeju_dict.py "<제주어사전 PDF 경로>"    # → data/raw/jeju_words.jsonl (Git에 올리지 않음)
python -m backend.db_init                                    # jeju_words 표 만들기
python scripts/load_jeju_words.py --dry-run                  # 정제만 해 보고 통계 보기 (DB 안 건드림)
python scripts/load_jeju_words.py                            # 표를 비우고 통째로 다시 넣기
```

- `load_jeju_words.py`는 **표를 비우고 다시 넣어요** → 공유 DB에 돌리기 전에 팀에 먼저 알리기. 넣는 동안·서비스 재시작 전에는 제주어 풀이 없이 동작해요 (초안은 그대로 만들어짐).
- 서비스는 켜질 때 사전을 한 번 메모리에 읽어요 → 다시 넣은 뒤에는 서비스 백엔드를 재시작해야 새 사전이 반영돼요.

### 양식 AI 평가 (기록물 양식 11종 · S-18)

말로 한 문장 → 맞는 양식 고르기·칸 채우기(`POST /api/forms/draft`)를 평가 세트 `ai/evals_forms.json`으로 검사해요.
프롬프트 `ai/prompts/form_draft.md`나 칸 정의 `backend/forms_spec.py`를 바꾸면 다시 돌려요. 편집툴 AI 탭의 평가는 기록 초안(record_draft)만 돌려요.

```powershell
python scripts/eval_forms.py                                 # .env의 AI 키로 진짜 AI를 불러요 (약 5분)
```

- 무료 AI(Groq)는 분당 토큰 한도가 있어 문장 사이를 22초 쉬어요(`EVAL_GAP_SEC`로 바꿈). 한도에 걸리면 `HTTP 502`로 실패해요.

### 바다 수온 받기 (특보 알림 F-01)

`/api/status`는 국립해양조사원 조위관측소(제주·서귀포·성산포·모슬포·추자도) 수온을 1시간마다 받아 `water_obs`에 쌓고, 하루 최고 수온으로 특보 단계를 코드가 판정해 `water_status`에 남겨요 (`backend/water.py`).

1. 공공데이터포털에서 **'국립해양조사원_조위관측소 최신 관측데이터'** 활용신청 → 인증키를 `.env`의 `OBSERVATION_API_KEY=`에 넣기 (팀 공유 키는 개인 메시지로)
2. `python -m backend.db_init` (`water_obs` 표 만들기, 공유 DB에는 이미 있음)
3. 서비스 백엔드를 켜면 바로 한 번 받고, 그다음 1시간마다 받아요. 손으로 받기: `python -m backend.water --days 7`

- 키가 없거나 쌓인 값이 없으면 `/api/status`가 `alert_level: "확인 필요"`(X-Mock 붙음)를 돌려줘요 → 화면은 수온 대신 '확인 필요'를 보여 주기.
- 화면 출처는 "국립해양조사원 ○○ 조위관측소"로 나가요 (공공저작물 출처표시).
- **관리자 화면** (기관·운영진 전용, 어민은 안 봄): http://localhost:5500/admin/ — 시안 단계라 PIN 없이 열려요 (`ADMIN_PIN`을 넣으면 PIN 칸이 나타남, 어가 통계를 붙이기 전엔 꼭 켜기). 설명: `docs/admin-dashboard.md`

### 시연용 가상 데이터 (관리자 통계 · 대표 계정 제주수산)

발표에서 관리자 통계를 보여 주려고 **가상 어가 33곳 + 대표 계정 '제주수산'(farm_id 1)**의 기록을 만들어요. 바다 수온은 2026년 여름 **실측**이고, 어가·기록은 전부 가상이에요.

1. `python -m backend.db_init` (farms에 `is_demo`·`stats_consent` 칸 추가, 공유 DB에는 이미 있음)
   · 새 DB라면 위 '처음 한 번'의 시드 3줄을 먼저 (가상 할 일 체크가 `task_templates`를 읽어요)
2. `python -m backend.demo_seed --water` — 2026-06-22~09-27 실측 수온 받기 (`OBSERVATION_API_KEY` 필요, 몇 분 걸림)
3. `python -m backend.demo_seed` — 가상 어가·기록 만들기 (지우고 다시 만들어서 여러 번 돌려도 같은 결과) · 지우기만: `--clear`

- 가상 어가는 `farms.is_demo = true`. 관리자 통계(`/api/admin/stats?data=demo`)는 화면에 늘 '시연용 가상 데이터'를 붙여요. 실제 통계(`data=real`)는 `ADMIN_PIN`이 있어야 열려요.
- 통계 동의(`stats_consent`) 어가만 세고, 동의 어가가 3곳 미만인 권역(시연에서는 추자도)은 숨겨요. 어가 이름·주소는 응답에 없어요.

## 실행

터미널 3개 (팀 서버 컴퓨터):

```powershell
uvicorn console.main:app --host 0.0.0.0 --port 8100            # 1) 편집툴
uvicorn backend.main:app --reload --host 0.0.0.0 --port 8010   # 2) 서비스 백엔드
```

```powershell
python -m http.server 5500 --directory frontend
```

## 각자 노트북 (모두)

**처음 한 번: git 이름·이메일** — 없으면 편집툴의 기록·PR 버튼이 `Author identity unknown`으로 멈춰요.

```powershell
git config --global user.name "내 이름"
git config --global user.email "GitHub 이메일"   # 비공개면 GitHub → Settings → Emails의 ...@users.noreply.github.com
```

공용 노트북이면 `--global` 없이 프로젝트 폴더 안에서 실행하세요 (이 저장소에만 적용). 체크리스트 '준비'의 **git 이름·이메일 설정** 항목이 자동으로 확인해요.

```powershell
git clone <저장소 주소>
cd <폴더>
copy .env.example .env      # DATABASE_URL = 공유 DB 주소 (Session pooler, 비밀번호 넣기)
start.bat                   # macOS: bash start.sh → 편집툴·서비스·화면이 같이 켜짐
```

- 편집툴 머리글의 **실시간** 점이 초록이면 공유 DB와 맞춰지는 중이에요 (노랑 '혼자' = .env에 DB 없음, 빨강 '끊김' = 연결 문제).
- **깃허브 버튼**(브랜치·기록·업로드·불러오기)은 내 노트북 편집툴(localhost)에서 동작해요.
  공유 파일 때문에 pull이 막히지 않도록 편집툴의 '불러오기·최신 main 받기·브랜치 이동' 버튼을 쓰는 걸 권해요.
  VS Code에서 직접 pull하다 '로컬 변경이 덮어써진다'고 막히면, 편집툴 깃허브 탭에서 같은 버튼을 누르세요 (공유 파일은 DB에 있으니 안전).
- **VS Code·Claude Code**: AI 명령 옆 **'Claude Code에 붙여넣기'**를 누르면 VS Code가 이 폴더를 열고 Claude Code 채팅 입력칸에 명령이 들어가요.
  바로 실행하지 않아요 — 확인·수정한 뒤 직접 Enter. 처음 보낸 채팅을 기억해서 다음 버튼부터 **같은 채팅**에 이어서 넣어요 (설정 탭에서 다른 채팅으로 바꾸기).
  필요한 것: VS Code + Claude Code 확장. 브라우저가 'Visual Studio Code 열기'를 물으면 허용. 긴 명령은 `.console/prompts/`에 파일로 넘겨요.
- PR 목록·체크리스트 자동 연결: 내 노트북에서 `gh auth login` 한 번
- 다른 팀원 화면을 같은 와이파이에서 볼 때: `http://<그 노트북 IP>:8100` + 팀 PIN (설정 탭에 표시)

## 공유 링크 (휴대폰 확인·멘토 공유)

```powershell
cloudflared tunnel --url http://localhost:8010
```

배포 없이 내 노트북 서비스를 잠깐 인터넷 주소(https://….trycloudflare.com)로 열어요. Ctrl+C로 끄면 주소도 사라져요.
서비스 서버가 화면까지 같이 내보내서 주소 하나로 돼요. 공개 주소라 `--allowed-mail 이메일`로 들어올 사람을 정하거나, AI 호출 제한을 켜 두세요.

## 배포 (심사위원용 고정 주소)

배포되는 것은 **GitHub main의 코드**, 데이터는 **클라우드 DB**예요.

1. 시연용 DB를 따로 만들기 (Supabase 프로젝트 하나 더 → 테스트 데이터가 심사 화면에 안 섞임) → `.env`의 `DATABASE_URL`을 시연용으로 바꾸고 위 '처음 한 번'의 표 만들기·시드 3줄 + '제주어사전 넣기'
2. 깃허브 탭 **'공유본 스냅샷 기록'** → 업로드 → PR → main 병합 (최신 문구·이미지가 main에 들어감)
3. Render(render.com) → New → Blueprint → 이 저장소 → `render.yaml`대로 생성 → 환경변수 `DATABASE_URL`(시연용), AI 키, `OBSERVATION_API_KEY` 입력
4. 주소를 project.json `urls.deploy`에 적으면 체크리스트가 확인해요

- 무료 서버는 15분 동안 요청이 없으면 잠들고 깨는 데 1분쯤 걸려요 → 심사 직전에 한 번 열어 두기
- 서버에 저장한 파일은 재시작하면 사라져요 → 데이터는 DB에만
- AI 호출 제한: `.env`(배포 서비스 환경변수)의 `AI_RATE_PER_MIN`(1분에 한 사람, 기본 10), `AI_DAILY_LIMIT`(하루 전체, 기본 300)
- Vercel도 FastAPI를 지원하지만, 오래 걸리는 AI 응답의 시간 제한은 플랜마다 달라서 확인이 필요해요

## AI 키

`.env`의 `AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL` (+ OpenAI 호환 서버면 `AI_BASE_URL`). 비어 있으면 mock 답으로 돌아요.

## 폴더

| 폴더 | 무엇 |
|---|---|
| `console/` | 팀 편집툴 (스킬이 만든 것. 고칠 일이 거의 없음) |
| `backend/` | 서비스 백엔드. `api.py`의 mock을 하나씩 진짜로 |
| `frontend/` | 화면 |
| `db/schema/` | 표 만들기 SQL |
| `ai/` | 프롬프트, 평가 세트 |
| `docs/` | 기획안, 결정 기록 |
| `project.json` | 프로젝트 스펙 — 역할, 화면, 연결 약속(API), 체크리스트 |
