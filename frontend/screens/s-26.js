// '수온 (일·주·월)' 화면 (S-26, /s-26) — 수온을 일간·주간·월간으로 나눠 보여 준다 (피그마 07 · 수온 섹션). 홈에서 여는 위치는 기획 확인 필요
// 관련 기능: F-01 (docs/spec/features.md) · 이 화면은 이 파일만 고친다
// 입력: copy/s-26.json · assets/ui/s-26/ · components/ · design/screens/s-26.json · design/feedback/
export default async function render(el, screen, { APIS, call, t, esc, defaultScreen }) {
  // TODO: 시안대로 만들기. 지금은 기본 화면을 보여 준다.
  return defaultScreen(el, screen);
}
