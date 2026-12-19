// '시작 선택' 화면 (A-03, /a-03) — 회원가입 / 연동 로그인 / 게스트 로그인 버튼과 "이미 계정이 있으신가요? 로그인" 링크
// 관련 기능: F-06 (docs/spec/features.md) · 이 화면은 이 파일만 고친다
// 입력: copy/a-03.json · assets/ui/a-03/ · components/ · design/screens/a-03.json · design/feedback/
export default async function render(el, screen, { APIS, call, t, esc, defaultScreen }) {
  // TODO: 시안대로 만들기. 지금은 기본 화면을 보여 준다.
  return defaultScreen(el, screen);
}
