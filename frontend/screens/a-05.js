// '연동 로그인' 화면 (A-05, /a-05) — 카카오·구글·네이버 로그인. 신규는 약관 동의 → 이름 확인 → 주소 입력, 이미 가입한 사람은 홈으로 간다
// 관련 기능: F-06 (docs/spec/features.md) · 이 화면은 이 파일만 고친다
// 입력: copy/a-05.json · assets/ui/a-05/ · components/ · design/screens/a-05.json · design/feedback/
export default async function render(el, screen, { APIS, call, t, esc, defaultScreen }) {
  // TODO: 시안대로 만들기. 지금은 기본 화면을 보여 준다.
  return defaultScreen(el, screen);
}
