// '기록 상세' 화면 (S-23, /s-23) — 기록 하나를 눌러 내용(날짜·수조·마릿수·증상·수온(출처)·사진)을 보고 고치거나 지운다. 수정하면 현재 마릿수·폐사율·피해율을 다시 계산하고 "수정됨"을 표시한다 [제안]. 삭제는 확인 창을 거친다
// 관련 기능: F-04 (docs/spec/features.md) · 이 화면은 이 파일만 고친다
// 입력: copy/s-23.json · assets/ui/s-23/ · components/ · design/screens/s-23.json · design/feedback/
export default async function render(el, screen, { APIS, call, t, esc, defaultScreen }) {
  // TODO: 시안대로 만들기. 지금은 기본 화면을 보여 준다.
  return defaultScreen(el, screen);
}
