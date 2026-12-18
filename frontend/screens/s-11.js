// '처음 설정' 화면 (S-11, /s-11) — 특보 해역, 특약 가입 여부, 수조 정보(입식일·마릿수·평균 무게) 입력. 나중에 고치는 곳은 [미정]
// 관련 기능: F-01, F-03, F-05 (docs/spec/features.md) · 이 화면은 이 파일만 고친다
// 입력: copy/s-11.json · assets/ui/s-11/ · components/ · design/screens/s-11.json · design/feedback/
export default async function render(el, screen, { APIS, call, t, esc, defaultScreen }) {
  // TODO: 시안대로 만들기. 지금은 기본 화면을 보여 준다.
  return defaultScreen(el, screen);
}
