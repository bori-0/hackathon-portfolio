// '수조 정보' 화면 (S-14, /s-14) — 수조별 마릿수·평균 무게·입식일을 보고, 수정(S-32)·자세히(S-24)·수조 추가(S-32)로 간다
// 관련 기능: F-07 · 시안: 15 내 정보 · 수조 정보 (IA의 양식동 격자 화면은 시안이 없어 목록형으로 만든다)
// 입력: copy/s-14.json · components/ui.js · design/screens/s-14.json
import * as ui from "../components/ui.js";

export default async function render(el, screen, { t }) {
  const body = ui.page(el, { top: ui.topBar({ title: t("title", "수조 정보") }), tab: "me" });
  const farm = ui.currentFarm();
  const guest = ui.isGuest();
  let tanks = ui.getState().tanks || [];
  const example = guest && !tanks.length;
  if (example) tanks = [
    { id: "ex3", name: "3번 수조", count: 4200, weightG: 800, stockedAt: "2026-04-12" },
    { id: "ex5", name: "5번 수조", count: 3600, weightG: 650, stockedAt: "2026-05-02" },
  ];
  const total = tanks.reduce((a, x) => a + (x.count || 0), 0);
  const dot = (d) => (d ? d.replaceAll("-", ".") : "—");

  const stat = (label, value, size = 15) =>
    `<div style="border-radius:var(--radius-tile);background:var(--color-tint);padding:8px 10px;display:flex;flex-direction:column;gap:2px"><small style="font-size:12px;color:var(--color-text-muted)">${ui.esc(label)}</small><b style="font-size:${size}px;font-weight:700">${value}</b></div>`;
  body.innerHTML = `
    <section class="fx-card tight" style="background:var(--alert-pre-bg);border-color:transparent;padding:14px 18px;gap:2px">
      <small style="color:var(--color-primary);font-weight:700;font-size:13px">${ui.esc(farm.name)} ${example ? ui.example() : ""}</small>
      <b class="fx-h2">${ui.esc(t("summary", "수조 {n}개 · 총 {total}마리").replace("{n}", tanks.length).replace("{total}", ui.fmt(total)))}</b>
    </section>
    ${tanks.length ? tanks.map((x) => ui.card(`
      <div class="fx-todo-head"><h2 class="fx-h3">${ui.esc([x.building, x.name].filter(Boolean).join(" · "))}</h2><button class="fx-btn secondary sm" data-edit="${ui.esc(x.id)}" style="min-height:28px;padding:0 12px;font-size:13px;font-weight:700;border-radius:var(--radius-pill);border-color:var(--color-border)">${ui.esc(t("edit", "수정"))}</button></div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">
        ${stat(t("count", "마릿수"), x.count != null ? ui.esc(ui.fmt(x.count) + t("unit_fish", "마리")) : "—")}
        ${stat(t("weight", "평균 무게"), x.weightG != null ? ui.esc(ui.fmt(x.weightG) + "g") : "—")}
        ${stat(t("stocked", "입식일"), ui.esc(dot(x.stockedAt)))}
      </div>
      <button class="fx-link" data-detail="${ui.esc(x.id)}" style="align-self:flex-end;min-height:32px;margin:-6px 0 -4px">${ui.esc(t("detail", "수조 자세히 보기"))} ${ui.icon("chevR", { size: 16 })}</button>`, "tight")).join("")
      : `<div class="fx-card tight fx-empty">${ui.esc(t("empty", "수조 정보를 넣어 주세요"))}</div>`}
    ${ui.btn(t("add", "+ 수조 추가"), { kind: "dashed", attrs: 'id="add" style="color:var(--color-primary);min-height:52px;border-radius:var(--radius-tile);border-width:1px"' })}
    <p class="fx-note" style="padding:0 4px;font-size:12px">${ui.esc(t("note", "폐사를 기록하면 그 수조의 마릿수가 자동으로 줄어요. 처음 설정에서 건너뛰었다면 여기서 언제든 넣을 수 있어요."))}</p>`;
  body.style.paddingTop = "8px"; // 시안: 본문 위 여백 8
  ui.bind(el);
  const gate = (fn) => () => (guest ? ui.guestGate(t) : fn());
  body.querySelector("#add").onclick = gate(() => ui.go("/s-32"));
  body.querySelectorAll("[data-edit]").forEach((b) => (b.onclick = gate(() => ui.go("/s-32", { tankId: b.dataset.edit }))));
  body.querySelectorAll("[data-detail]").forEach((b) => (b.onclick = () => ui.go("/s-24", { tankId: b.dataset.detail })));
}
