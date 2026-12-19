// '회원가입' 화면 (A-04, /a-04) — 약관 동의 → 정보 입력(아이디·비밀번호·이름·주소·휴대폰 번호) → 문자 인증
// 관련 기능: F-06 (docs/spec/features.md) · 이 화면은 이 파일만 고친다
// 입력: copy/a-04.json · assets/ui/a-04/ · components/ · design/screens/a-04.json · design/feedback/
export default async function render(el, screen, { APIS, call, t, esc, defaultScreen }) {
  // TODO: 시안대로 만들기. 지금은 기본 화면을 보여 준다.
  return defaultScreen(el, screen);
}
