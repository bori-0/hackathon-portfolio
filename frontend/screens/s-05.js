// '말로 기록' 화면 (/s-05) — 입력하고 초안 확인 후 저장. AI 실패 시 직접 입력
// 이 화면은 이 파일만 고친다. 입력: copy/s-05.json(문구) · assets/ui/s-05/(이미지) · design/screens/s-05.json(시안·메모) · design/feedback/(핀)
// 쓰는 API: record_draft, record_save — await call(APIS.<id>) → { data, mock }
export default async function render(el, screen, { APIS, call, t, esc, defaultScreen }) {
  // TODO: 시안대로 만들기. 지금은 기본 화면(약속 API 결과 그대로)을 보여 준다.
  return defaultScreen(el, screen);
}
