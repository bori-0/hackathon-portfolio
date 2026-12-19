// '기록' 화면 (S-08, /s-08) — 폐사일지와 사육관리일지를 날짜별로 모아 보고, 누르면 기록 상세(S-23). 맨 위 [+ 입식·출하](S-22)
// 관련 기능: F-04, F-11 · 시안: 10 기록 · S-08 기록 · 쓰는 API: records, tasks
// 입력: copy/s-08.json · components/ui.js · design/screens/s-08.json
import * as ui from "../components/ui.js";

const md = (d) => (d ? `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일` : "");
// 시안(10 · S-08 · 12/19 최신) — 맨 위 꽉 찬 [+ 입식·출하] 알약 · 세그먼트(전체/사육관리일지/폐사일지) · 날짜별 작은 카드(배지+시각 / 제목 / 한 줄)
const CSS = `
.s08 .fx-body { gap: 10px; padding-top: 4px; }
.s08 .s08-stock { min-height: 44px; border-radius: var(--radius-pill); font-size: 15px; }
.s08 .fx-chips.seg .fx-chip { min-height: 36px; font-size: 14px; font-weight: 600; }
.s08 .fx-chips.seg .fx-chip.on { font-weight: 800; }
.s08 .s08-forms { align-self: flex-end; min-height: 32px; font-size: 13px; }
.s08 .s08-day { font-size: 13px; font-weight: 700; color: var(--color-text-muted); padding: 6px 2px 0; display: flex; align-items: center; gap: 6px; }
.s08 .s08-card { padding: 14px 18px; border-radius: 14px; gap: 4px; }
.s08 .s08-head { display: flex; align-items: center; gap: 8px; }
.s08 .s08-head .fx-badge { min-height: 20px; font-size: 11px; padding: 0 6px; }
.s08 .s08-time { font-size: 12px; color: var(--color-text-muted); }
.s08 .s08-big { font-size: 16px; font-weight: 800; line-height: 1.4; }
.s08 .s08-line { font-size: 13px; color: var(--color-text-muted); line-height: 1.5; }
.s08 .s08-report { align-self: flex-start; min-height: 32px; font-size: 13px; padding: 0; }
.s08 .s08-none { padding: 12px 18px; font-size: 13px; color: var(--color-text-muted); }
`;
if (!document.getElementById("css-s-08")) document.head.insertAdjacentHTML("beforeend", `<style id="css-s-08">${CSS}</style>`);
const addDays = (d, n) => { const x = new Date(d + "T00:00:00+09:00"); x.setDate(x.getDate() + n); return new Date(x.getTime() + 9 * 3600e3).toISOString().slice(0, 10); };

export default async function render(el, screen, { APIS, call, t }) {
  // IA(12/19 결정): 기록 맨 위 [+ 입식·출하] → S-22. 시안(12/19)처럼 본문 맨 위 꽉 찬 알약 버튼, 상단 바는 제목만
  const stockBtn = `<button class="fx-btn primary full s08-stock" data-go="/s-22">${ui.icon("plus", { size: 18 })}<span>${ui.esc(t("stock_btn", "입식·출하"))}</span></button>`;
  const body = ui.page(el, { top: ui.topBar({ title: t("title", "기록"), back: false }), tab: "me", cls: "s08" });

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
      const shown = c.items.filter((it) => it.done).slice(0, 2); // 시안: 끝낸 할 일 이름만
      return `<section class="fx-card s08-card">
        <div class="s08-head">${ui.badge(t("care_title", "사육관리일지"), "grey")}</div>
        <b class="s08-big">${ui.esc(t("care_line", "할 일 {total}개 중 {done}개 완료").replace("{total}", c.total).replace("{done}", c.done))}</b>
        ${shown.length ? `<p class="s08-line">${ui.esc(shown.map((it) => it.title).join(" · "))}</p>` : ""}
      </section>`;
    };
    const deathCard = (r) => {
      // 남은 기한: 신고 안내(S-09)가 report_guide에서 받아 둔 값을 먼저 쓰고, 없으면 종료일 + 10일 계산
      const rp = ui.getState().reports || {};
      const left = rp.endDate && rp.cityDaysFor === rp.endDate && typeof rp.cityDaysLeft === "number" ? rp.cityDaysLeft : ui.dday(rp.endDate, 10);
      const sub = [r.symptom ? `${t("symptom", "증상")}: ${r.symptom}` : "", r.count != null && r.content ? r.content : "",
        `${t("report_left", "신고 남은 기한")} ${left == null ? "[0]" : left}${t("days", "일")}`].filter(Boolean).join(" · ");
      return `<section class="fx-card s08-card" data-id="${ui.esc(r.id)}" style="cursor:pointer" role="button" tabindex="0">
        <div class="s08-head">${ui.badge(t("death_tag", "폐사일지"), "warn")}<small class="s08-time">${ui.esc(r.time || "")}</small>${r.example ? ui.example() : ""}</div>
        <b class="s08-big">${r.tank ? ui.esc(r.tank) + " · " : ""}${ui.esc(t("flatfish", "광어"))} ${r.count != null ? ui.esc(ui.fmt(r.count) + t("unit_fish", "마리")) : ui.esc(r.content || "")}</b>
        <p class="s08-line">${ui.esc(sub)}</p>
        <button class="fx-link s08-report" data-report="1">${ui.esc(t("report_btn", "신고 안내 보기"))} ${ui.icon("chevR", { size: 14 })}</button>
      </section>`;
    };
    body.innerHTML = `
      ${stockBtn}
      ${ui.chips("kind", [{ value: "전체", label: t("f_all", "전체") }, { value: "사육관리일지", label: t("f_care", "사육관리일지") }, { value: "폐사일지", label: t("f_death", "폐사일지") }], filter).replace('class="fx-chips"', 'class="fx-chips seg"')}
      <button class="fx-link s08-forms" data-forms>${ui.esc(t("forms_btn", "양식으로 서류 만들기"))} ${ui.icon("chevR", { size: 14 })}</button>
      ${days.map((d, i) => {
        const ds = filter !== "사육관리일지" ? deaths.filter((r) => r.date === d) : [];
        const cc = filter !== "폐사일지" ? careCard(d) : "";
        const label = d === day0 ? t("today", "오늘") : d === day1 ? t("yesterday", "어제") : "";
        return `<h2 class="s08-day">${ui.esc(label ? label + " · " : "")}${ui.esc(md(d))}${example && i === 0 ? ` ${ui.example()}` : ""}</h2>
          ${ds.map(deathCard).join("")}${cc}
          ${!ds.length && !cc ? `<div class="fx-card s08-card s08-none">${ui.esc(t("no_death", "폐사 기록 없음"))}</div>` : ""}`;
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
