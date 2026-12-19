// '전송 결과' 화면 (S-20, /s-20) — 전송 중 → 완료 / 실패(재시도, 출력해서 가져가기 안내). 본선은 모의 전송 실패 시 다시 보내기·PDF로 받기 [제안, 12/19]
// 관련 기능: F-11 (docs/spec/features.md) · 이 화면은 이 파일만 고친다
// 입력: copy/s-20.json · assets/ui/s-20/ · components/ · design/screens/s-20.json · design/feedback/
export default async function render(el, screen, { APIS, call, t, esc, defaultScreen }) {
  // TODO: 시안대로 만들기. 지금은 기본 화면을 보여 준다.
  return defaultScreen(el, screen);
}
