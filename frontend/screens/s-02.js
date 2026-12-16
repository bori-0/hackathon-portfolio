// '양식 정보 입력' 화면 (/s-02) — 마릿수, 무게 등 입력
// 이 화면은 이 파일만 고친다. 입력: copy/s-02.json(문구) · assets/ui/s-02/(이미지) · design/screens/s-02.json(시안·메모) · design/feedback/(핀)
// 쓰는 API: (project.json api 참고) — await call(APIS.<id>) → { data, mock }
export default async function render(el, screen, { APIS, call, t, esc, defaultScreen }) {
  // TODO: 시안대로 만들기. 지금은 기본 화면(약속 API 결과 그대로)을 보여 준다.
  return defaultScreen(el, screen);
}
