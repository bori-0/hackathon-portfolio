// '입식·출하 입력' 화면 (S-22, /s-22) — 입식(날짜·수조·마릿수·크기)과 출하(날짜·수조·마릿수·무게)를 간단히 입력한다. 저장하면 수조 정보의 현재 마릿수·입식일이 바뀌고 입식일지·출하일지에 자동 기록된다. 입식·출하 정보가 필요한 기능 버튼을 눌렀는데 기록이 없을 때 열린다. 기록 탭 맨 위 [+ 입식·출하] 버튼으로도 열린다(12/19)
// 관련 기능: F-12 (docs/spec/features.md) · 이 화면은 이 파일만 고친다
// 입력: copy/s-22.json · assets/ui/s-22/ · components/ · design/screens/s-22.json · design/feedback/
export default async function render(el, screen, { APIS, call, t, esc, defaultScreen }) {
  // TODO: 시안대로 만들기. 지금은 기본 화면을 보여 준다.
  return defaultScreen(el, screen);
}
