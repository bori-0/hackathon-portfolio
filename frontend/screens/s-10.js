// '신고 안내 · 특약 있음' 화면 (S-10, /s-10) — 행정 신고 + 수협 사고 접수·보험금 청구, 기준액 − 보험금 = 지원(추정)
// 관련 기능: F-05 · 흐름은 S-09와 같고(같은 코드 renderReport 사용) 1·3·4단계만 특약 있음 내용이 들어간다
// 입력: copy/s-10.json(없는 키는 기본값) · design/screens/s-10.json · API report_guide · 금액은 지어내지 않는다 (N-01)
import { renderReport } from "./s-09.js";

export default async function render(el, screen, ctx) {
  return renderReport(el, screen, ctx, true);
}
