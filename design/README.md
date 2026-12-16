# design/ — 디자인 입력 (AI가 읽는 곳)

편집툴 디자인 탭에서 넣으면 여기에 파일로 저장돼요. 화면을 만드는 AI는 이 폴더를 먼저 읽어요.

| 폴더 | 무엇 | 편집툴 |
|---|---|---|
| `screens/<화면>.json` | 화면 상태 · 피그마 링크 · 메모 | 화면 목록 |
| `links/*.json` | 프로토타입·디자인 파일 링크 | 피그마·링크 |
| `assets/<화면>/<이름>.json` | 이미지 설명 (실제 파일은 `frontend/assets/ui/<화면>/`) | 버튼·이미지 |
| `feedback/*.json` | 화면 위 핀 피드백 (x·y %, 글, 상태) | 미리보기 피드백 모드 |

문구는 `frontend/copy/<화면>.json`, 색·글꼴은 `frontend/tokens.css`.
