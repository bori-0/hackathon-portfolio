// '결정 카드' 화면 (/s-03) — 두 선택의 손익 기준 비교. 확인 필요 값은 '확인 필요'로 표시
// 이 화면은 이 파일만 고친다. 입력: copy/s-03.json(문구) · assets/ui/s-03/(이미지) · design/screens/s-03.json(시안·메모) · design/feedback/(핀)
// 쓰는 API: shipment — await call(APIS.<id>) → { data, mock }
export default async function render(el, screen, { APIS, call, t, esc, defaultScreen }) {
  // TODO: 시안대로 만들기. 지금은 기본 화면(약속 API 결과 그대로)을 보여 준다.
  return defaultScreen(el, screen);
}
