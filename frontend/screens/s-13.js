// '휴대폰 번호 변경' 화면 (S-13, /s-13) — 새 번호로 문자 인증을 다시 한다
// 관련 기능: F-08 (docs/spec/features.md) · 이 화면은 이 파일만 고친다
// 입력: copy/s-13.json · assets/ui/s-13/ · components/ · design/screens/s-13.json · design/feedback/
export default async function render(el, screen, { APIS, call, t, esc, defaultScreen }) {
  // TODO: 시안대로 만들기. 지금은 기본 화면을 보여 준다.
  return defaultScreen(el, screen);
}
