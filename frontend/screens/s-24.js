// '수조 정보 (수조 하나)' 화면 (S-24, /s-24) — 수조별 마릿수·평균 무게·입식일·최근 폐사·출하, 수조 온도계 있음/없음, 최근 기록, 입식·출하 입력·폐사 기록하기
// 관련 기능: F-07 · 시안: 11 S-24 수조 하나
// 입력: copy/s-24.json · components/ui.js · design/screens/s-24.json
import * as ui from "../components/ui.js";

// 시안(11 · S-24) 크기: 카드 패딩 16/18 · 반경 18 · 칸 이름 12 · 값 17/700 · 최근 기록 카드 패딩 4/18 · 버튼 52 반경 16
const CSS = `
.s24 .fx-body { gap: 14px; padding-top: 4px; }
.s24 .fx-card.tight { padding: 16px 18px; border-radius: 18px; }
.s24 .fx-big { font-size: 32px; }
.s24 .s24-grid { row-gap: 12px; }
.s24 .s24-grid small { font-size: 12px; }
.s24 .s24-grid b { font-size: 17px; font-weight: 700; }
.s24 .fx-chips.seg .fx-chip { min-height: 44px; font-size: 15px; }
.s24 .s24-now { color: var(--color-primary); font-size: 15px; }
.s24 .fx-card .fx-note { font-size: 13px; }
.s24 .fx-section-title { font-size: 13px; font-weight: 500; margin: 4px 4px -6px; }
.s24 .s24-recent { padding: 4px 18px; }
.s24 .s24-recent .fx-row { padding: 10px 0; min-height: 60px; }
.s24 .s24-recent .fx-row-text b { font-size: 16px; }
.s24 .s24-recent .fx-row-text small { font-size: 13px; }
.s24 .s24-recent .fx-row .chev { color: var(--color-text); }
.s24 .fx-btn.full { border-radius: 16px; }
.s24 .fx-btn.secondary { border-color: var(--color-primary); }
`;
if (!document.getElementById("css-s-24")) document.head.insertAdjacentHTML("beforeend", `<style id="css-s-24">${CSS}</style>`);
const dot = (d) => (d ? d.replaceAll("-", ".") : "—");
const md = (d) => (d ? `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일` : "");
const daysSince = (d) => (d ? Math.floor((new Date(ui.today()) - new Date(d)) / 86400e3) + 1 : null);

export default async function render(el, screen, { t }) {
  const id = ui.params().tankId;
  const s = ui.getState();
  let tank = (s.tanks || []).find((x) => String(x.id) === String(id));
  const example = !tank;
  if (example) tank = { id: "ex", building: "2동", name: "3번 수조", species: "광어", count: 4200, weightG: 800, stockedAt: "2026-04-12", thermo: true };
  const recs = example
    ? [{ kind: "폐사", count: 30, date: "2026-08-14", note: t("ex_cause", "고수온 추정") }, { kind: "입식", count: 4200, date: "2026-04-12" }]
    : (s.records || []).filter((r) => r.tank === tank.name).slice(-5).reverse();
  const lastDeath = recs.find((r) => r.kind === "폐사");
  const lastShip = recs.find((r) => r.kind === "출하");
  let thermo = !!tank.thermo;

  const body = ui.page(el, { top: ui.topBar({ title: [tank.building, tank.name].filter(Boolean).join(" · ") }), tab: "home", cls: "s24" });
  const draw = () => {
    body.innerHTML = `
      ${ui.card(`
        <div style="display:flex;gap:8px;align-items:center">${ui.badge(tank.species || t("flatfish", "광어"))}${example ? ui.example() : ""}<span class="fx-note">${ui.esc(t("days", "입식 {n}일째").replace("{n}", daysSince(tank.stockedAt) ?? "—"))}</span></div>
        <div class="fx-big">${tank.count != null ? ui.esc(ui.fmt(tank.count) + t("unit_fish", "마리")) : "—"}</div>
        <div class="fx-grid2 s24-grid">
          <div><small class="fx-note">${ui.esc(t("weight", "평균 무게"))}</small><br><b>${tank.weightG != null ? ui.esc((tank.weightG / 1000).toFixed(1) + "kg") : "—"}</b></div>
          <div><small class="fx-note">${ui.esc(t("stocked", "입식일"))}</small><br><b>${ui.esc(dot(tank.stockedAt))}</b></div>
          <div><small class="fx-note">${ui.esc(t("last_death", "최근 폐사"))}</small><br><b>${lastDeath ? ui.esc(`${ui.fmt(lastDeath.count)}마리 · ${Number(lastDeath.date.slice(5, 7))}/${Number(lastDeath.date.slice(8, 10))}`) : ui.esc(t("none", "없음"))}</b></div>
          <div><small class="fx-note">${ui.esc(t("last_ship", "최근 출하"))}</small><br><b>${lastShip ? ui.esc(`${ui.fmt(lastShip.count)}마리 · ${md(lastShip.date)}`) : ui.esc(t("none", "없음"))}</b></div>
        </div>`, "tight")}
      ${ui.card(`<h2 class="fx-h3">${ui.esc(t("thermo", "수조 온도계"))}</h2>
        <div class="seg">${ui.chips("thermo", [{ value: "있음", label: t("yes", "있음") }, { value: "없음", label: t("no", "없음") }], thermo ? "있음" : "없음")}</div>
        ${thermo ? `<b class="s24-now">${ui.esc(t("thermo_now", "지금 수온 {temp}°C · 10분 전").replace("{temp}", example ? "27.4" : "[00.0]"))}</b>` : ""}
        <p class="fx-note">${ui.esc(t("thermo_help", "온도계가 없으면 가까운 관측소 수온을 써요"))}</p>`, "tight")}
      <h2 class="fx-section-title">${ui.esc(t("recent", "최근 기록"))}</h2>
      <section class="fx-card flat tight s24-recent">${recs.length ? recs.map((r) => ui.row({ title: `${r.kind} ${ui.fmt(r.count)}${t("unit_fish", "마리")}`, sub: `${md(r.date)}${r.note ? " · " + r.note : r.symptom ? " · " + r.symptom : ""}`, attrs: r.id ? `data-rec="${r.id}"` : "" })).join("") : `<div class="fx-empty">${ui.esc(t("no_recent", "아직 기록이 없어요"))}</div>`}</section>
      ${ui.btn(t("stock_btn", "입식·출하 입력"), { attrs: 'id="stock"' })}
      ${ui.btn(t("death_btn", "폐사 기록하기"), { kind: "secondary", attrs: 'id="death"' })}`;
    ui.bind(el);
    body.querySelector(".seg .fx-chips").classList.add("seg");
    ui.onChips(body, "thermo", (v) => {
      thermo = v === "있음";
      if (!example) ui.setState((st) => ({ tanks: st.tanks.map((x) => (String(x.id) === String(id) ? { ...x, thermo } : x)) }));
      draw();
    });
    body.querySelector("#stock").onclick = () => ui.go("/s-22", { tankId: tank.id, tankName: [tank.building, tank.name].filter(Boolean).join(" · ") });
    body.querySelector("#death").onclick = () => ui.go("/s-06", { manual: true, tank: tank.name });
    body.querySelectorAll("[data-rec]").forEach((b) => (b.onclick = () => ui.go("/s-23", { id: b.dataset.rec })));
  };
  draw();
}
