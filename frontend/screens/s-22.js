// '입식·출하 입력' 화면 (S-22, /s-22) — 입식(날짜·수조·마릿수·크기)과 출하(날짜·수조·마릿수·무게)를 넣으면 수조 마릿수·입식일이 바뀌고 일지에 남는다
// 관련 기능: F-12 · 시안: 11 S-22 입식·출하 입력 (시안은 출하 탭만 있어 입식 탭은 같은 모양으로 만든다)
// 입력: copy/s-22.json · components/ui.js · design/screens/s-22.json
import * as ui from "../components/ui.js";

// 동그라미 느낌표 (시안: 노란 확인 상자 머리)
const WARN = `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="currentColor"/><path d="M12 7v6M12 16.5v.5" stroke="var(--caution-bg)" stroke-width="2.4" stroke-linecap="round"/></svg>`;
// 시안(11 · S-22) 크기: 칸 이름 13 · 입력 48 · 세그먼트 50 · 확인 상자 패딩 16/18 · 버튼 52 반경 16
const CSS = `
.s22 .fx-body { gap: 14px; padding-top: 4px; }
.s22 .fx-label { font-size: 13px; font-weight: 500; }
.s22 .fx-field { gap: 6px; }
.s22 .fx-input-wrap input, .s22 select { min-height: 48px; font-size: 16px; padding: 0 14px; }
.s22 .s22-sel select { appearance: none; -webkit-appearance: none; padding-right: 44px; background-image: none; }
.s22 .s22-chev { position: absolute; right: 14px; pointer-events: none; color: var(--color-text); }
.s22 .fx-chips.seg .fx-chip { min-height: 42px; font-size: 15px; }
.s22 .fx-chips.seg .fx-chip.on { font-weight: 800; }
.s22 #chk { display: flex; flex-direction: column; gap: 6px; padding: 16px 18px; border-radius: 18px; }
.s22 #chk[hidden] { display: none; }
.s22 .s22-chk-t { display: flex; align-items: center; gap: 8px; font-size: 15px; }
.s22 .s22-chk-l { font-size: 14px; font-weight: 500; color: var(--color-text); }
.s22 #save { border-radius: 16px; }
`;
if (!document.getElementById("css-s-22")) document.head.insertAdjacentHTML("beforeend", `<style id="css-s-22">${CSS}</style>`);

export default async function render(el, screen, { t }) {
  const p = ui.params();
  const s = ui.getState();
  const tanks = s.tanks || [];
  const label = (x) => [x.building, x.name].filter(Boolean).join(" · ");
  let mode = p.mode || "출하";
  let tankId = p.tankId ?? tanks[0]?.id ?? "";

  const body = ui.page(el, { top: ui.topBar({ title: t("title", "입식·출하 입력") }), tab: "home", cls: "s22" });
  if (ui.isGuest()) {
    body.innerHTML = `<div class="fx-empty">${ui.esc(t("guest", "가입하면 입식·출하를 기록할 수 있어요"))}</div>`;
    ui.guestGate(t);
    return;
  }
  const draw = () => {
    const ship = mode === "출하";
    const tank = tanks.find((x) => String(x.id) === String(tankId));
    body.innerHTML = `
      <div class="seg">${ui.chips("mode", [{ value: "입식", label: t("m_stock", "입식") }, { value: "출하", label: t("m_ship", "출하") }], mode)}</div>
      <label class="fx-field"><span class="fx-label">${ui.esc(t("tank", "수조"))} ${p.fromDecision ? ui.badge(t("from_decision", "결정 카드에서 채움")) : ""}</span>
        <span class="fx-input-wrap s22-sel"><select id="tank">${tanks.length ? tanks.map((x) => `<option value="${ui.esc(x.id)}" ${String(x.id) === String(tankId) ? "selected" : ""}>${ui.esc(label(x))}</option>`).join("") : `<option value="">${ui.esc(p.tankName || t("no_tank", "수조 정보를 먼저 넣어 주세요"))}</option>`}</select>${ui.icon("chevD", { size: 20, cls: "s22-chev" })}</span></label>
      <label class="fx-field"><span class="fx-label">${ui.esc(ship ? t("ship_date", "출하 날짜") : t("stock_date", "입식 날짜"))}</span><span class="fx-input-wrap"><input type="date" id="d" value="${ui.today()}"></span></label>
      ${ui.field({ id: "cnt", label: ship ? t("ship_count", "출하 마릿수") : t("stock_count", "입식 마릿수"), type: "number", placeholder: "[0]", unit: t("unit_fish", "마리"), attrs: 'inputmode="numeric" min="1"' })}
      ${ship ? ui.field({ id: "wt", label: t("avg_weight", "평균 무게"), type: "number", placeholder: "[0.0]", unit: "kg", attrs: 'inputmode="decimal" min="0" step="0.1"' })
             : ui.field({ id: "wt", label: t("stock_size", "크기"), type: "number", placeholder: "[0]", unit: "cm", attrs: 'inputmode="numeric" min="0"' })}
      ${ship ? ui.field({ id: "to", label: t("buyer", "출하처 (선택)"), placeholder: t("buyer_ph", "예: 한림수협") }) : ""}
      <div class="fx-box-note caution" id="chk" hidden></div>
      ${ui.btn(t("save", "저장"), { attrs: 'id="save"' })}`;
    ui.bind(el);
    body.querySelector(".seg .fx-chips").classList.add("seg");
    ui.onChips(body, "mode", (v) => { mode = v; draw(); });
    body.querySelector("#tank").onchange = (e) => { tankId = e.target.value; preview(); };
    const cnt = body.querySelector("#cnt"), chk = body.querySelector("#chk");
    const preview = () => {
      const n = Number(cnt.value) || 0, tk = tanks.find((x) => String(x.id) === String(tankId));
      if (!n || !tk || tk.count == null) { chk.hidden = true; return; }
      const left = ship ? tk.count - n : tk.count + n;
      chk.hidden = false;
      chk.innerHTML = `<b class="s22-chk-t">${WARN} ${ui.esc(t("check_title", "저장 전에 한 번 확인해요"))}</b><span class="s22-chk-l">${ui.esc((ship ? t("check_ship", "출하 {n}마리 → 남는 고기 {left}마리") : t("check_stock", "입식 {n}마리 → 수조 마릿수 {left}마리")).replace("{n}", ui.fmt(n)).replace("{left}", ui.fmt(Math.max(0, left))))}</span>`;
      if (ship && left < 0) chk.innerHTML += `<span class="s22-chk-l">${ui.esc(t("check_over", "수조 마릿수보다 많아요"))}</span>`;
    };
    cnt.oninput = preview;
    body.querySelector("#save").onclick = () => {
      const n = Math.floor(Number(cnt.value) || 0), date = body.querySelector("#d").value || ui.today();
      const w = Number(body.querySelector("#wt").value) || null;
      if (n <= 0) { ui.snackbar(t("need_count", "마릿수를 넣어 주세요")); return; }
      const tk = tanks.find((x) => String(x.id) === String(tankId));
      ui.setState((st) => ({
        tanks: (st.tanks || []).map((x) => (String(x.id) !== String(tankId) ? x
          : ship ? { ...x, count: Math.max(0, (x.count || 0) - n), weightG: w ? Math.round(w * 1000) : x.weightG }
                 : { ...x, count: (x.count || 0) + n, stockedAt: date })),
        records: [...(st.records || []), { id: Date.now(), date, kind: mode, tank: tk?.name || "", building: tk?.building || "", count: n,
          weightKg: ship ? w : null, sizeCm: ship ? null : w, buyer: ship ? body.querySelector("#to").value.trim() : "", content: `${mode} ${n}마리`, createdAt: new Date().toISOString() }],
      }));
      ui.snackbar(t("saved", "{mode}을 기록했어요").replace("{mode}", mode));
      ui.back();
    };
  };
  draw();
}
