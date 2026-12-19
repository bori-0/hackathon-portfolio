// '자주 묻는 질문' 화면 (S-17, /s-17) — 근거를 특보 기준 / 오늘 할 일 / 신고·지원 / 보험으로 묶어 한두 문장 요약과 출처·확인 상태를 보여 준다 S-02 [근거]에서 해당 항목으로 바로 열림 [제안, 12/19]
// 관련 기능: F-10 (docs/spec/features.md) · 이 화면은 이 파일만 고친다
// 입력: copy/s-17.json · assets/ui/s-17/ · components/ · design/screens/s-17.json · design/feedback/
export default async function render(el, screen, { APIS, call, t, esc, defaultScreen }) {
  // TODO: 시안대로 만들기. 지금은 기본 화면을 보여 준다.
  return defaultScreen(el, screen);
}
