// '양식 · 서류 작성' 화면 (S-18, /s-18) — 피해 신고서 / 진단 의뢰서, 최근 폐사 기록 가져오기, 빈 필수 칸 표시, 미리보기
// 관련 기능: F-11 · 가져온 칸은 '확인필요'로 표시. 게스트는 가입 안내
// 입력: copy/s-18.json · design/screens/s-18.json · 기록은 ui.getState().records (시연용)
import * as ui from "../components/ui.js";
import { latestMortality } from "./s-09.js";

// 시안(12 · S-18) 크기: 칩 36 · 가져오기 상자 패딩 16/18 · 칸 이름 13 + 확인필요 배지 · 입력 48 · 빈 필수 칸은 노란 테두리
const CSS = `
.s18 .fx-body { gap: 14px; padding-top: 4px; }
.s18 .fx-chip { min-height: 36px; font-size: 14px; font-weight: 600; }
.s18 .fx-chip.on { font-weight: 800; }
.s18 .s18-imp { background: var(--alert-pre-bg); padding: 16px 18px; border-radius: 18px; gap: 10px; font-size: 14px; font-weight: 500; }
.s18 .s18-imp .fx-btn { min-height: 44px; border-radius: 14px; font-size: 15px; }
.s18 .fx-label { font-size: 13px; font-weight: 500; }
.s18 .fx-label .fx-badge { min-height: 20px; font-size: 11px; padding: 0 6px; border-radius: 4px; }
.s18 .fx-field { gap: 6px; }
.s18 .fx-input-wrap input { min-height: 48px; font-size: 15px; padding: 0 14px; }
.s18 .fx-field.err input { border-color: var(--caution-fg); box-shadow: 0 0 0 1px var(--caution-fg); }
.s18 .fx-field.err .fx-label { color: var(--color-text); }
.s18 .fx-help.err { color: var(--caution-fg); font-size: 12px; }
.s18 #b-preview { border-radius: 16px; }
`;
if (!document.getElementById("css-s-18")) document.head.insertAdjacentHTML("beforeend", `<style id="css-s-18">${CSS}</style>`);

export default async function render(el, screen, { t }) {
  const p = ui.params();
  const st = { kind: p.kind || "damage", f: p.fields || { date: "", tank: "", count: "", cause: "", amount: "" }, filled: p.filled || [], tried: !!p.tried };

  function fieldHtml(key, label, { required = false, mic = false } = {}) {
    const flagged = st.filled.includes(key);
    const empty = required && st.tried && !String(st.f[key] || "").trim();
    const lab = `${ui.esc(label)}${flagged ? ` <span class="fx-badge example">${ui.esc(t("needs_check", "확인필요"))}</span>` : ""}`;
    return `<label class="fx-field ${empty ? "err" : ""}" for="f-${key}"><span class="fx-label">${lab}</span>
      <span class="fx-input-wrap"><input id="f-${key}" value="${ui.esc(st.f[key])}" placeholder="${ui.esc(mic ? t("ph_speak", "말하거나 입력하세요") : "")}">
      ${mic ? `<button type="button" class="fx-icon-btn plain" id="b-mic-${key}" aria-label="${ui.esc(t("mic_label", "말로 입력"))}" style="position:absolute;right:6px">${ui.icon("mic")}</button>` : ""}</span>
      ${empty ? `<span class="fx-help err" role="alert">${ui.esc(t("required_empty", "비어 있는 필수 칸이에요"))}</span>` : ""}</label>`;
  }

  function read() { for (const k of Object.keys(st.f)) { const i = el.querySelector("#f-" + k); if (i) st.f[k] = i.value; } }

  function draw() {
    const body = ui.page(el, { top: ui.topBar({ title: t("top_title", "서류 작성") }), tab: "home", cls: "s18" });
    const damage = st.kind === "damage";
    body.innerHTML = `
      <div class="fx-chips" data-chips="kind">
        <button type="button" class="fx-chip ${damage ? "on" : ""}" data-value="damage" style="${damage ? "background:var(--color-text);border-color:var(--color-text)" : ""}">${ui.esc(t("chip_damage", "피해 신고서"))}</button>
        <button type="button" class="fx-chip ${!damage ? "on" : ""}" data-value="diag" style="${!damage ? "background:var(--color-text);border-color:var(--color-text)" : ""}">${ui.esc(t("chip_diag", "진단 의뢰서"))}</button>
      </div>
      ${damage ? `
      <div class="fx-card tint s18-imp"><span>${ui.esc(t("import_hint", "최근 폐사 기록으로 칸을 채울 수 있어요"))}</span>
        ${ui.btn(t("import", "가져오기"), { ic: "download", attrs: 'id="b-import"' })}</div>
      ${fieldHtml("date", t("f_date", "피해 일자"))}
      ${fieldHtml("tank", t("f_tank", "피해 수조"))}
      ${fieldHtml("count", t("f_count", "폐사 수량"))}
      ${fieldHtml("cause", t("f_cause", "원인"))}
      ${fieldHtml("amount", t("f_amount", "피해 금액 (필수)"), { required: true, mic: true })}
      ${ui.btn(t("preview", "미리보기"), { attrs: 'id="b-preview"' })}` : `
      <div class="fx-card tint s18-imp"><span>${ui.esc(t("diag_hint", "진단 의뢰서는 폐사 기록으로 초안을 만들어요"))}</span>
        ${ui.btn(t("diag_open", "병성감정의뢰서 초안 보기"), { attrs: 'data-go="/s-33"' })}</div>
      <p class="fx-note">${ui.esc(t("diag_note", "병성감정의뢰서 공식 서식은 확인 중이에요. 병명과 약은 앱이 알려 주지 않아요."))} ${ui.needsCheck(t("needs_check2", "확인 필요"))}</p>`}`;
    ui.bind(el);
    el.querySelectorAll('[data-chips="kind"] .fx-chip').forEach((b) => (b.onclick = () => { read(); st.kind = b.dataset.value; draw(); }));
    el.querySelector("#b-import")?.addEventListener("click", () => {
      if (ui.isGuest()) return ui.guestGate(t);
      read();
      const r = latestMortality();
      if (!r) return ui.snackbar(t("no_record", "가져올 폐사 기록이 없어요. 직접 입력해 주세요"));
      const tank = [r.building, r.tank].filter(Boolean).join(" · ");
      Object.assign(st.f, { date: r.date || "", tank, count: r.count != null ? `${ui.fmt(r.count)}${t("unit_fish", "마리")}` : "", cause: st.f.cause || t("cause_default", "고수온 추정") });
      st.filled = ["date", "tank", "count"];
      draw();
      ui.snackbar(t("imported", "기록에서 칸을 채웠어요. '확인필요' 칸을 확인해 주세요"));
    });
    el.querySelector("#b-mic-amount")?.addEventListener("click", () => el.querySelector("#f-amount").focus());
    el.querySelector("#b-preview")?.addEventListener("click", () => {
      if (ui.isGuest()) return ui.guestGate(t);
      read(); st.tried = true;
      ui.go("/s-19", { fields: st.f, filled: st.filled, kind: st.kind });
    });
  }
  draw();
}
