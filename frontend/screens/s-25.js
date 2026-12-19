// '양식장 관리' 화면 (S-25, /s-25) — 양식장 목록, 이름 바꾸기, 삭제(확인 창 한 번, 마지막 하나는 지울 수 없음). [+ 양식장 추가하기]를 누르면 이 화면 안에서 이름·주소 입력 → 해역 자동 표시(확인·변경) → 특약·수조 정보(건너뛰기 가능) 단계로 진행한다. 홈 맨 위 양식장 목록의 [+ 양식장 추가하기]도 이 추가 단계로 온다. 해역·특약·사업자등록번호는 양식장마다 따로 [제안, 12/19]
// 관련 기능: F-07, F-08 (docs/spec/features.md) · 이 화면은 이 파일만 고친다
// 입력: copy/s-25.json · assets/ui/s-25/ · components/ · design/screens/s-25.json · design/feedback/
export default async function render(el, screen, { APIS, call, t, esc, defaultScreen }) {
  // TODO: 시안대로 만들기. 지금은 기본 화면을 보여 준다.
  return defaultScreen(el, screen);
}
