// '수조 정보 (수조 하나)' 화면 (S-24, /s-24) — S-14의 격자에서 칸을 누르면 열린다. 수조별 입식일·마릿수·평균 무게·온도계 있음/없음, "모든 수조에 같은 값 적용", "수조 없음" 바꾸기(마릿수가 남아 있으면 확인 창)
// 관련 기능: F-07 (docs/spec/features.md) · 이 화면은 이 파일만 고친다
// 입력: copy/s-24.json · assets/ui/s-24/ · components/ · design/screens/s-24.json · design/feedback/
export default async function render(el, screen, { APIS, call, t, esc, defaultScreen }) {
  // TODO: 시안대로 만들기. 지금은 기본 화면을 보여 준다.
  return defaultScreen(el, screen);
}
