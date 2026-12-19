// '내 프로필' 화면 (S-28, /s-28) — 이름 · 양식장 주소(주소 검색 S-31) · 휴대폰 번호(번호 바꾸기 S-13) 고치기
// 관련 기능: F-08 · 이 화면은 이 파일만 고친다 · 시안: 피그마 15 내 정보 · 내 프로필 [IA 추가 12/19]
// 입력: copy/s-28.json · components/ui.js · design/screens/s-28.json
import * as ui from "../components/ui.js";

const mask = (p) => (p ? String(p).replace(/^(\d{3})-?\d{3,4}-?(\d{4})$/, "$1-****-$2") : "010-****-1234");

export default async function render(el, screen, { t }) {
  const s = ui.getState();
  const p = ui.params();
  const u = s.user || {};
  // 주소 검색에서 돌아오면 params에 address가 있다 (입력 중이던 이름도 함께 돌려받는다)
  const d = { name: p.name ?? u.name ?? "", address: p.address ?? u.address ?? "", addressDetail: p.addressDetail ?? u.addressDetail ?? "" };
  const body = ui.page(el, { top: ui.topBar({ title: t("title", "내 프로필") }), tab: "me" });
  body.innerHTML = `
    ${ui.field({ id: "name", label: t("name", "이름"), value: d.name, placeholder: t("name_ph", "[이름]"), attrs: 'autocomplete="name"' })}
    ${ui.field({ id: "addr", label: t("addr", "양식장 주소"), value: [d.address, d.addressDetail].filter(Boolean).join(" "), placeholder: t("addr_ph", "[양식장 주소]"), attrs: 'readonly style="background:var(--color-bg)"',
      help: t("addr_help", "주소를 바꾸면 특보 해역과 수온 관측소도 함께 바뀌어요"),
      action: `<button type="button" class="fx-btn secondary sm" id="find" style="border-color:var(--color-border-strong)">${ui.esc(t("find", "주소 검색"))}</button>` })}
    ${ui.field({ id: "phone", label: t("phone", "휴대폰 번호"), value: mask(u.phone), attrs: 'readonly style="background:var(--color-bg)"',
      help: t("phone_help", "번호를 바꾸면 새 번호로 문자 인증을 다시 해요"),
      action: `<button type="button" class="fx-btn secondary sm" data-go="/s-13" style="border-color:var(--color-border-strong)">${ui.esc(t("change_phone", "번호 바꾸기"))}</button>` })}
    ${ui.btn(t("save", "저장"), { attrs: 'id="save"' })}`;
  body.style.paddingTop = "8px"; // 시안: 본문 위 여백 8
  ui.bind(el);
  const $ = (q) => el.querySelector(q);
  $("#find").onclick = () => ui.go("/s-31", { returnTo: "/s-28", name: $("#name").value });
  $("#save").onclick = () => {
    const name = $("#name").value.trim();
    if (!name) { $("#name").focus(); return ui.snackbar(t("need_name", "이름을 넣어 주세요")); }
    const st = ui.getState();
    ui.setState({ user: { ...(st.user || {}), name, address: d.address, addressDetail: d.addressDetail } });
    ui.snackbar(t("saved", "저장했어요"));
    ui.go("/s-12");
  };
}
