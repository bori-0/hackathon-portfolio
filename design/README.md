# design/ — 디자인 입력 (AI가 읽는 곳)

편집툴 디자인 탭에서 넣으면 여기에 파일로 저장돼요. 화면을 만드는 AI는 이 폴더를 먼저 읽어요.

| 폴더 | 무엇 | 편집툴 |
|---|---|---|
| `screens/<화면>.json` | 화면 상태 · 피그마 링크 · 메모 | 화면 목록 |
| `components/*.json` | 공통 컴포넌트 (변형·쓰는 화면·시안 위치·참고 이미지) | 컴포넌트 |
| `links/*.json` | 프로토타입·디자인 파일 링크 | 피그마·링크 |
| `assets/<화면>/<이름>.json` | 이미지 설명 (실제 파일은 `frontend/assets/ui/<화면>/`) | 버튼·이미지 |
| `feedback/*.json` | 화면 위 핀 피드백 (x·y %, 글, 상태) | 미리보기 피드백 모드 |

문구는 `frontend/copy/<화면>.json`, 색·글꼴은 `frontend/tokens.css`.

## 홈 시안

- 디자인 시스템: `jangdam_design_system.md` (장담 v1.0, 2026-12 — 원본 PDF `장담_디자인시스템_종합.pdf`). 컬러·타이포·레이아웃·컴포넌트 15종·상태 화면·보이스
- (예전 `fishcare_design.md` v2는 12/19 21:22 편집툴에서 지움 — main 기록에는 남아 있어요)
- 기준 시안: https://claude.ai/artifact/Tfym1tq4J2f1NhugZHrfvP (작성자만 열림)
- `assets/s-01/`의 이미지와 `home-desktop.webp`는 v1(데스크톱) 시안이라 v2 홈에서는 쓰지 않아요.
- 시안의 수온·단계·할 일은 예시예요. 실제 값은 API에서 받고, 확인 안 된 값은 '확인 필요'로 표시해요.
