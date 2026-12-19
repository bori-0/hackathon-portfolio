// '스플래시' 화면 (A-01, /a-01) — 앱 로고를 보여 준다. 로그인된 기록이 있으면 홈(S-01)으로 바로 간다 [제안]
// 관련 기능: F-06 (docs/spec/features.md) · 이 화면은 이 파일만 고친다
// 입력: copy/a-01.json · assets/ui/a-01/ · components/ · design/screens/a-01.json · design/feedback/
export default async function render(el, screen, { APIS, call, t, esc, defaultScreen }) {
  // TODO: 시안대로 만들기. 지금은 기본 화면을 보여 준다.
  return defaultScreen(el, screen);
}
