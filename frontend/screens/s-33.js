// '병성감정의뢰서 초안' 화면 (S-33, /s-33) — 신고 안내 4단계 '질병이 의심되나요?'에서 연다 [피그마 추가 12/19]
// 관련 기능: F-11 · 폐사 기록에서 가져온 칸은 '기록', 수온은 '자동', 원인은 '확인 필요'. 병명과 약은 알려 주지 않는다
// 입력: copy/s-33.json · design/screens/s-33.json · 기록은 ui.getState().records (시연용)
import * as ui from "../components/ui.js";
import { latestMortality } from "./s-09.js";

// 시안(12 · S-33) 크기: 안내 13/700 · 서류 카드 패딩 16/18 · 제목 18/800 가운데 + 밑줄 · 줄 이름 13(폭 94) + 값 15/700 왼쪽 · 표시 배지 오른쪽 · 버튼 알약 52
const CSS = `
.s33 .fx-body { gap: 14px; padding-top: 4px; }
.s33 .s33-warn { font-size: 13px; font-weight: 700; padding: 12px 14px; border-radius: 14px; }
.s33 .s33-card { padding: 14px 18px 8px; border-radius: 18px; gap: 0; }
.s33 .s33-title { font-size: 18px; font-weight: 800; text-align: center; padding: 6px 0 12px; border-bottom: 1px solid var(--color-border); display: flex; justify-content: center; align-items: center; gap: 6px; }
.s33 .s33-row { display: flex; align-items: center; gap: 8px; min-height: 42px; }
.s33 .s33-row + .s33-row { border-top: 1px solid var(--color-border); }
.s33 .s33-row > span:first-child { flex: 0 0 94px; font-size: 13px; color: var(--color-text-muted); }
.s33 .s33-row > b { flex: 1; font-size: 15px; font-weight: 700; }
.s33 .s33-row .fx-badge { min-height: 22px; font-size: 12px; }
.s33 .s33-note { font-size: 12px; color: var(--color-text-muted); line-height: 1.5; }
.s33 .s33-btns .fx-btn { border-radius: var(--radius-pill); }
.s33 .s33-btns #b-edit { flex: 0 0 122px; border-color: var(--color-border-strong); }
`;
if (!document.getElementById("css-s-33")) document.head.insertAdjacentHTML("beforeend", `<style id="css-s-33">${CSS}</style>`);

export default async function render(el, screen, { t }) {
  const st = ui.getState();
  const farm = ui.currentFarm();
  const r = latestMortality();
  const tag = (k) => (k === "rec" ? ui.badge(t("tag_rec", "기록")) : k === "auto" ? ui.badge(t("tag_auto", "자동")) : k === "check" ? ui.needsCheck(t("tag_check", "확인 필요")) : "");
  const rows = [
    [t("r_who", "의뢰인"), st.user?.name || t("ph_name", "[이름]"), ""],
    [t("r_addr", "양식장 주소"), st.user?.address || farm?.addr || t("ph_addr", "[양식장 주소]"), ""],
    [t("r_fish", "어종 · 사육 수"), `${t("fish_default", "광어")} · ${t("ph_count", "[0]마리")}`, ""],
    [t("r_tank", "수조"), r ? [r.building, r.tank].filter(Boolean).join(" · ") || t("ph_tank", "[수조]") : t("ex_tank", "2동 · 3번 수조"), "rec"],
    [t("r_start", "폐사 시작일"), r?.date || t("ex_date", "2026.08.14"), "rec"],
    [t("r_count", "폐사 수량"), r ? `${ui.fmt(r.count)}${t("unit_fish", "마리")}` : t("ex_count", "30마리"), "rec"],
    [t("r_symptom", "증상"), r?.symptom || (r ? "—" : t("ex_symptom", "배가 부었어요")), "rec"],
    [t("r_temp", "당시 수온"), r?.temp != null ? `${r.temp}°C` : t("ph_temp", "[00.0]°C"), "auto"],
    [t("r_cause", "원인 추정"), t("cause_default", "고수온 추정"), "check"],
  ];
  const body = ui.page(el, {
    top: ui.topBar({ title: t("top_title", "병성감정의뢰서 초안") }), tab: "me", cls: "s33",
  });
  body.innerHTML = `
    <div class="fx-box-note warn s33-warn">${ui.esc(t("draft_note", "초안이에요. 수산질병관리사가 확인한 뒤 제출해요. 병명과 약은 앱이 알려 주지 않아요."))}</div>
    ${ui.card(`<h2 class="s33-title">${ui.esc(t("doc_title", "병성감정 의뢰서"))}${!r ? ` ${ui.example(t("ex_tag", "예시"))}` : ""}</h2>
      <div>${rows.map(([k, v, g]) => `<div class="s33-row"><span>${ui.esc(k)}</span><b>${ui.esc(v)}</b>${tag(g)}</div>`).join("")}</div>`, "s33-card")}
    <p class="s33-note">${ui.esc(t("from_note", "“기록” 표시 칸은 폐사 기록에서 가져왔어요. 틀린 곳은 고치기에서 바꿀 수 있어요."))}</p>
    <div class="fx-btns s33-btns">
      ${ui.btn(t("edit", "고치기"), { kind: "secondary", full: false, attrs: 'id="b-edit"' })}
      ${ui.btn(t("pdf", "PDF로 받기"), { attrs: 'id="b-pdf"' })}
    </div>`;
  ui.bind(el);
  el.querySelector("#b-edit").onclick = () => (r ? ui.go("/s-23", { id: r.id, edit: true }) : ui.back());
  el.querySelector("#b-pdf").onclick = () => (ui.isGuest() ? ui.guestGate(t) : window.print());
}
