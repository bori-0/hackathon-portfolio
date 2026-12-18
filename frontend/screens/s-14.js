// '수조 정보' 화면 (S-14, /s-14) — 수조 정보(입식일·마릿수·평균 무게)를 직접 입력·수정한다. 건너뛴 사용자에게 보내는 푸시와 폐사 기록 때의 입력 요청이 여기로 이어진다
// 관련 기능: F-07 (docs/spec/features.md) · 이 화면은 이 파일만 고친다
// 입력: copy/s-14.json · assets/ui/s-14/ · components/ · design/screens/s-14.json · design/feedback/
export default async function render(el, screen, { APIS, call, t, esc, defaultScreen }) {
  // TODO: 시안대로 만들기. 지금은 기본 화면을 보여 준다.
  return defaultScreen(el, screen);
}
