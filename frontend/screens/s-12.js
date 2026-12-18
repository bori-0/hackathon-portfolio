// '내 정보 관리' 화면 (S-12, /s-12) — 내 프로필, 해역·특약 설정, 알림 설정, 권한 설정 안내, 로그아웃, 회원 탈퇴(확인 창). 하위 화면을 어떻게 나눌지는 디자인과 정한다 [미정]
// 관련 기능: F-08 (docs/spec/features.md) · 이 화면은 이 파일만 고친다
// 입력: copy/s-12.json · assets/ui/s-12/ · components/ · design/screens/s-12.json · design/feedback/
export default async function render(el, screen, { APIS, call, t, esc, defaultScreen }) {
  // TODO: 시안대로 만들기. 지금은 기본 화면을 보여 준다.
  return defaultScreen(el, screen);
}
