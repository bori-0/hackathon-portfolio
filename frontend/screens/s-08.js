// '기록' 화면 (S-08, /s-08) — 폐사일지와 사육관리일지를 날짜별로 모아 보고, 누르면 기록 상세(S-23). 맨 위 [+ 입식·출하](S-22)
// 관련 기능: F-04, F-11 · 시안: 10 기록 · S-08 기록 · 쓰는 API: records, tasks
// 입력: copy/s-08.json · components/ui.js · design/screens/s-08.json
import * as ui from "../components/ui.js";

const md = (d) => (d ? `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일` : "");
// 시안(10 · S-08) 크기: 칩 36 · 날짜 제목 14 · 카드 패딩 18/20 · 반경 18 · 할 일 줄 14 · 신고 버튼 44 알약
const CSS = `
.s08 .fx-body { gap: 14px; padding-top: 4px; }
.s08 .fx-chip { min-height: 36px; font-size: 14px; font-weight: 600; padding: 0 14px; }
.s08 .fx-chip.on { font-weight: 800; }
.s08 .s08-day { font-size: 14px; font-weight: 500; color: var(--color-text-muted); padding: 8px 4px 0; display: flex; align-items: center; gap: 6px; }
.s08 .s08-card { padding: 18px 20px; border-radius: 18px; gap: 10px; }
.s08 .s08-ttl { font-size: 16px; font-weight: 700; }
.s08 .s08-prog { height: 6px; background: var(--color-tint); }
.s08 .s08-tasks { list-style: none; margin: 4px 0 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.s08 .s08-tasks li { display: flex; align-items: center; gap: 8px; font-size: 14px; }
.s08 .s08-tasks li > span:not(.s08-sq) { flex: 1; }
.s08 .s08-tasks small { font-size: 12px; color: var(--color-text-muted); }
.s08 .s08-sq { flex: none; width: 16px; height: 16px; border: 1.5px solid var(--color-border-strong); border-radius: 4px; }
.s08 .s08-time { font-size: 12px; color: var(--color-text-muted); }
.s08 .s08-big { font-size: 19px; font-weight: 800; line-height: 1.4; }
.s08 .s08-lines { display: flex; flex-direction: column; gap: 2px; margin-top: -4px; }
.s08 .s08-lines p { font-size: 13px; color: var(--color-text-muted); line-height: 1.5; }
.s08 .s08-report { min-height: 44px; border-radius: var(--radius-pill); font-size: 15px; margin-top: 4px; }
.s08 .s08-none { padding: 14px 20px; font-size: 14px; color: var(--color-text-muted); }
`;
if (!document.getElementById("css-s-08")) document.head.insertAdjacentHTML("beforeend", `<style id="css-s-08">${CSS}</style>`);
const addDays = (d, n) => { const x = new Date(d + "T00:00:00+09:00"); x.setDate(x.getDate() + n); return new Date(x.getTime() + 9 * 3600e3).toISOString().slice(0, 10); };

export default async function render(el, screen, { APIS, call, t }) {
  // IA(12/19 결정): 기록 맨 위 [+ 입식·출하] → S-22. 시안에는 없어 상단 바 오른쪽에 작은 버튼으로 둔다
  const stockBtn = ui.isGuest() ? "" : `<button class="fx-btn tint sm" data-go="/s-22" style="min-height:36px;font-size:14px">${ui.icon("plus", { size: 16 })}<span>${ui.esc(t("stock_btn", "입식·출하"))}</span></button>`;
  const body = ui.page(el, { top: ui.topBar({ title: t("title", "기록"), right: stockBtn }), tab: "me", cls: "s08" });

  if (ui.isGuest()) {
    body.innerHTML = ui.card(`<h2 class="fx-h2">${ui.esc(t("guest_title", "가입하면 기록을 남길 수 있어요"))}</h2>
      <p class="fx-sub">${ui.esc(t("guest_body", "폐사일지와 사육관리일지는 회원만 저장돼요. 게스트로 넣은 값은 가입 뒤에도 이어져요."))}</p>
      ${ui.btn(t("guest_signup", "회원가입"), { attrs: 'data-go="/a-04"' })}`);
    ui.bind(el);
    return;
  }

  body.innerHTML = `<div class="fx-skeleton" style="height:160px"></div>`;
  const farm = ui.currentFarm(), day0 = ui.today(), day1 = addDays(day0, -1);
  let example = false;

  // 폐사 기록: API + 이 기기에 남긴 것
  let deaths = [];
  try {
    const { data } = await call(APIS.records, { query: { farm_id: farm.id } });
    deaths = (data?.records || []).filter((r) => r.kind === "폐사").map((r) => ({ id: "api-" + r.record_id, date: r.record_date, content: r.content, api: true }));
  } catch {}
  const local = (ui.getState().records || []).filter((r) => r.kind === "폐사");
  deaths = [...local, ...deaths.filter((a) => !local.some((l) => l.date === a.date && l.content === a.content))];

  // 사육관리일지: 오늘 할 일 체크 현황
  const care = {};
  for (const d of [day0, day1]) {
    try {
      const { data } = await call(APIS.tasks, { query: { farm_id: farm.id, date: d } });
      if (data?.tasks) care[d] = { done: data.done_count, total: data.total, items: data.tasks };
    } catch {}
  }
  if (!deaths.length && !Object.keys(care).length) {
    example = true;
    care[day0] = { done: 2, total: 3, items: [
      { title: t("ex_task1", "사료 공급 중단"), done: true, via: t("via_voice", "말로 기록") },
      { title: t("ex_task2", "산소 공급 장치 점검"), done: true },
      { title: t("ex_task3", "차광막 상태 확인"), done: false }] };
    care[day1] = { done: 0, total: 0, items: [] };
    deaths = [{ id: "ex", date: day0, time: "[시각]", tank: "3번 수조", count: 30, size: null, symptom: "배가 부었어요", content: "", example: true }];
  }

  let filter = "전체";
  const draw = () => {
    const days = [...new Set([day0, day1, ...deaths.map((r) => r.date)])].filter(Boolean).sort().reverse();
    const careCard = (d) => {
      const c = care[d];
      if (!c) return "";
      const pct = c.total ? Math.round((c.done / c.total) * 100) : 0;
      return `<section class="fx-card s08-card">
        <div class="fx-todo-head"><h3 class="s08-ttl">${ui.esc(t("care_title", "사육관리일지"))}</h3>${ui.badge(t("care_prog", "{total}개 중 {done}개 완료").replace("{total}", c.total).replace("{done}", c.done), d === day0 ? "grey" : "solid")}</div>
        <div class="fx-progress s08-prog"><span style="width:${pct}%"></span></div>
        ${c.items.length ? `<ul class="s08-tasks">${c.items.slice(0, 5).map((it) => `<li class="${it.done ? "done" : ""}">${it.done ? ui.icon("check", { size: 16 }) : `<span class="s08-sq"></span>`}<span>${ui.esc(it.title)}</span>${it.via ? `<small>${ui.esc(it.via)}</small>` : ""}</li>`).join("")}</ul>` : ""}
      </section>`;
    };
    const deathCard = (r) => {
      const left = ui.dday(ui.getState().reports?.endDate, 10);
      return `<section class="fx-card s08-card" data-id="${ui.esc(r.id)}" style="cursor:pointer" role="button" tabindex="0">
        <div class="fx-todo-head"><span>${ui.badge(t("death_tag", "폐사일지"), "warn")} ${r.example ? ui.example() : ""}</span><small class="s08-time">${ui.esc(r.time || "")}</small></div>
        <b class="s08-big">${r.tank ? ui.esc(r.tank) + " · " : ""}${ui.esc(t("flatfish", "광어"))} ${r.count != null ? ui.esc(ui.fmt(r.count) + t("unit_fish", "마리")) : ui.esc(r.content || "")}</b>
        <div class="s08-lines">
        ${r.api ? "" : `<p>${ui.esc(t("size", "크기"))} ${r.size ? ui.esc(r.size + "cm") : "[00]cm"} · ${ui.esc(t("symptom", "증상"))}: ${ui.esc(r.symptom || "—")}</p>
        <p>${ui.esc(t("auto_line", "그때 수조 수온 [00.0]°C · 용존산소 [0.0]ppm"))}</p>`}
        <p>${ui.esc(t("report_left", "신고 남은 기한"))} ${left == null ? "[0]" : ui.esc(left)}${ui.esc(t("days", "일"))}</p></div>
        <button class="fx-btn primary full s08-report" data-report="1"><span>${ui.esc(t("report_btn", "신고 안내 보기"))}</span></button>
</section>`;
    };
    // 입식·출하(S-22)는 수조 하나(S-24)의 [입식·출하 입력]에서 연다 — 시안의 기록 화면에는 입구가 없다
    body.innerHTML = `
      ${ui.chips("kind", [{ value: "전체", label: t("f_all", "전체") }, { value: "사육관리일지", label: t("f_care", "사육관리일지") }, { value: "폐사일지", label: t("f_death", "폐사일지") }], filter)}
      <button class="fx-link" data-forms style="align-self:flex-end">${ui.esc(t("forms_btn", "양식으로 서류 만들기"))} ${ui.icon("chevR", { size: 16 })}</button>
      ${days.map((d, i) => {
        const ds = deaths.filter((r) => r.date === d);
        const label = d === day0 ? t("today", "오늘") : d === day1 ? t("yesterday", "어제") : "";
        return `<h2 class="s08-day">${ui.esc(label ? label + " · " : "")}${ui.esc(md(d))}${example && i === 0 ? ` ${ui.example()}` : ""}</h2>
          ${filter !== "폐사일지" ? careCard(d) : ""}
          ${filter !== "사육관리일지" ? (ds.length ? ds.map(deathCard).join("") : `<div class="fx-card s08-card s08-none">${ui.esc(t("no_death", "폐사 기록 없음"))}</div>`) : ""}`;
      }).join("")}`;
    ui.bind(el);
    ui.onChips(body, "kind", (v) => { filter = v; draw(); });
    body.querySelector("[data-forms]").onclick = () => ui.go("/s-18"); // IA: 기록에서 양식(S-18)을 연다
    body.querySelectorAll("[data-id]").forEach((c) => {
      const open = (e) => { if (e.target.closest("[data-report]")) return ui.go("/s-09"); ui.go("/s-23", { id: c.dataset.id }); };
      c.onclick = open; c.onkeydown = (e) => { if (e.key === "Enter") open(e); };
    });
  };
  draw();
}
