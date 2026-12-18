// '알림 권한 안내' 화면 (A-02, /a-02) — 알림 권한만 요청한다. 허용·거부 모두 시작 선택으로 간다
// 관련 기능: F-06, F-08 (docs/spec/features.md) · 이 화면은 이 파일만 고친다
// 입력: copy/a-02.json · assets/ui/a-02/ · components/ · design/screens/a-02.json · design/feedback/
export default async function render(el, screen, { APIS, call, t, esc, defaultScreen }) {
  // TODO: 시안대로 만들기. 지금은 기본 화면을 보여 준다.
  return defaultScreen(el, screen);
}
