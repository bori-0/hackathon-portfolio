// '검색' 화면 (S-16, /s-16) — 입력하는 동안 연관 검색어를 보여 주고 일치하는 기능·화면을 연결한다. 실행하면 글자 일치 결과를 먼저 보여 주고, 결과가 없거나 문장이면 AI가 화면을 고른다 AI 대기는 최대 3초(임시값), 결과는 "이 화면이 맞나요? [열기]"로 제안만 [제안, 12/19] 결과가 없으면 [말하기]를 보여 준다. [제안, 12/19]
// 관련 기능: F-09 (docs/spec/features.md) · 이 화면은 이 파일만 고친다
// 입력: copy/s-16.json · assets/ui/s-16/ · components/ · design/screens/s-16.json · design/feedback/
export default async function render(el, screen, { APIS, call, t, esc, defaultScreen }) {
  // TODO: 시안대로 만들기. 지금은 기본 화면을 보여 준다.
  return defaultScreen(el, screen);
}
