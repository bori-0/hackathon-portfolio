// '양식' 화면 (S-18, /s-18) — "가져오기", 빈 칸 채우기(음성·글자), 내려받기, 제출. 기록에서 열고 신고 안내(S-09, S-10)에서도 이어질 수 있다 [제안]. 게스트는 모달·스낵바로 가입을 안내한다. 양식 내용은 다음 단계 [미정]. 병성감정의뢰서도 이 안에 둔다(공식 서식 파일은 팀·기획 모두 보유, 12/19) 쓰던 서류 이어 쓰기 [제안, 12/19]
// 관련 기능: F-11 (docs/spec/features.md) · 이 화면은 이 파일만 고친다
// 입력: copy/s-18.json · assets/ui/s-18/ · components/ · design/screens/s-18.json · design/feedback/
export default async function render(el, screen, { APIS, call, t, esc, defaultScreen }) {
  // TODO: 시안대로 만들기. 지금은 기본 화면을 보여 준다.
  return defaultScreen(el, screen);
}
