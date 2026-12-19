// '접수 내역' 화면 (S-21, /s-21) — 접수 확인 보관, 접수 내역 목록, 남은 기한(D-7 임박·기한 지남 안내), 접수 확인을 못 받은 경우 표시 D-7부터 안내하고 D-3·D-1에 푸시 [제안, 12/19] 비면 [양식 보기]를 보여 준다. [제안, 12/19]
// 관련 기능: F-11 (docs/spec/features.md) · 이 화면은 이 파일만 고친다
// 입력: copy/s-21.json · assets/ui/s-21/ · components/ · design/screens/s-21.json · design/feedback/
export default async function render(el, screen, { APIS, call, t, esc, defaultScreen }) {
  // TODO: 시안대로 만들기. 지금은 기본 화면을 보여 준다.
  return defaultScreen(el, screen);
}
