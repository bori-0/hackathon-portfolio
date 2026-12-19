// '로그인' 화면 (A-06, /a-06) — 아이디·비밀번호 로그인. 5번 연속 틀리면 5분간 막는다 [제안]
// 관련 기능: F-06 (docs/spec/features.md) · 이 화면은 이 파일만 고친다
// 입력: copy/a-06.json · assets/ui/a-06/ · components/ · design/screens/a-06.json · design/feedback/
export default async function render(el, screen, { APIS, call, t, esc, defaultScreen }) {
  // TODO: 시안대로 만들기. 지금은 기본 화면을 보여 준다.
  return defaultScreen(el, screen);
}
