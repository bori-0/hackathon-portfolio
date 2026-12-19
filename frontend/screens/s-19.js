// '서류 미리보기·최종 점검' 화면 (S-19, /s-19) — 채워진 서류를 보고 고친 뒤 완료한다. AI가 채운 칸은 "확인 필요"로 표시한다. 제출 버튼을 누르면 확인 창(받는 기관·첨부 목록·보내는 개인정보)이 뜬다. 찍은 폐사 사진을 첨부 목록에 쓸 수 있다 [제안]
// 관련 기능: F-11 (docs/spec/features.md) · 이 화면은 이 파일만 고친다
// 입력: copy/s-19.json · assets/ui/s-19/ · components/ · design/screens/s-19.json · design/feedback/
export default async function render(el, screen, { APIS, call, t, esc, defaultScreen }) {
  // TODO: 시안대로 만들기. 지금은 기본 화면을 보여 준다.
  return defaultScreen(el, screen);
}
