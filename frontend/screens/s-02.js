// '오늘 할 일' 화면 (S-02, /s-02) — 단계별 할 일 체크, 질병 공통 점검, 용존산소 입력. 피그마: 06 · S-02 오늘 할 일
// 관련 기능: F-02 · 쓰는 API: tasks, task_check — 실패하면 시안의 예시 9개(기본 체크 목록)로 끝까지 동작한다 (N-02)
import * as ui from "../components/ui.js";

// 시안 예시 (API가 없을 때 기본 목록). 출처 확인이 안 된 항목은 '확인 필요'로 둔다
const EXAMPLE_GROUPS = [
  { key: "feed", title: ["grp_feed", "사료"], note: ["grp_feed_note", "주의보 · 경보"], items: [
    { id: "ex1", title: ["t_feed", "사료 공급 중단"], reason: ["t_feed_r", "주의보부터는 사료를 주지 않아요"], oxygen: false }] },
  { key: "oxy", title: ["grp_oxy", "산소 · 설비"], note: ["", ""], items: [
    { id: "ex2", title: ["t_oxy", "산소 공급 장치 가동 확인"], reason: ["t_oxy_r", "수온이 오르면 녹아 있는 산소가 줄어요"], oxygen: true },
    { id: "ex3", title: ["t_gen", "비상 발전기 · 정전 대비 점검"], reason: ["t_gen_r", "[관리요령 항목 확인 필요]"] }] },
  { key: "chk", title: ["grp_chk", "점검"], note: ["", ""], items: [
    { id: "ex4", title: ["t_shade", "차광막 상태 확인"], reason: ["t_shade_r", "햇빛을 막아 수온 상승을 늦춰요"] },
    { id: "ex5", title: ["t_temp", "수조 수온 재기"], reason: ["t_temp_r", "홈에서 바로 입력할 수 있어요"] }] },
  { key: "dis", title: ["grp_dis", "질병 공통 점검"], note: ["grp_dis_note", "고수온기"], items: [
    { id: "ex6", title: ["t_density", "밀도"], reason: ["t_density_r", "수조 안 마릿수가 너무 많지 않은지"] },
    { id: "ex7", title: ["t_isolate", "격리"], reason: ["t_isolate_r", "이상한 개체는 따로 옮기기"] },
    { id: "ex8", title: ["t_stress", "스트레스"], reason: ["t_stress_r", "선별 · 이동 같은 작업 줄이기"] },
    { id: "ex9", title: ["t_immune", "면역"], reason: ["t_immune_r", "[관리요령 내용 확인 필요]"] }] },
];
// 시안(06 · S-02) 크기: 카드 안 여백 16×20, 제목 15/800 + 밑줄, 할 일 행 56 · 제목 15/700 · 이유 13
const CSS = `
.s02 .fx-body { gap: 12px; }
.s02 .s02-card { padding: 16px 20px; gap: 0; border-radius: 22px; }
.s02 .s02-sum { gap: 8px; }
.s02 .s02-sum .prog { font-size: 14px; font-weight: 800; }
.s02 .s02-sum b.h { font-size: 16px; font-weight: 800; }
.s02 .s02-sum .basis { font-size: 12px; color: var(--color-text-muted); }
.s02 .s02-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; padding-bottom: 6px; border-bottom: 1px solid var(--color-border); }
.s02 .s02-head b { font-size: 15px; font-weight: 800; }
.s02 .s02-head span { font-size: 12px; color: var(--color-text-muted); }
.s02 .s02-item { display: flex; align-items: center; gap: 12px; min-height: 56px; padding: 6px 0; }
.s02 .s02-item + .s02-item { border-top: 1px solid var(--color-border); }
.s02 .s02-item .t { flex: 1; display: flex; flex-direction: column; gap: 1px; }
.s02 .s02-item .t b { font-size: 15px; font-weight: 700; }
.s02 .s02-item .t small { font-size: 12.5px; color: var(--color-text-muted); }
.s02 .s02-item .t .s02-why { min-height: 28px; padding: 2px 0; align-self: flex-start; }
.s02 .s02-item .fx-tick { width: 40px; height: 40px; margin-right: -8px; }
.s02 .s02-do { gap: 10px; }
.s02 .s02-do .s02-head { border: 0; padding: 0; }
.s02 .s02-do .row { display: flex; align-items: center; gap: 10px; }
.s02 .s02-do input { flex: 1; min-width: 0; height: 48px; padding: 0 14px; font: inherit; font-size: 16px; color: var(--color-text); border: 1px solid var(--color-border); border-radius: var(--radius-tile); background: var(--color-bg); }
.s02 .s02-do input:focus { outline: none; border-color: var(--color-primary); }
.s02 .s02-do .unit { font-size: 14px; color: var(--color-text-muted); width: 34px; }
.s02 .s02-do .fx-chip { min-height: 32px; padding: 0 12px; font-size: 13px; border: 1px dashed var(--color-text); }
.s02 .s02-foot { font-size: 12px; letter-spacing: -0.3px; color: var(--color-text-muted); padding: 0 2px; word-break: keep-all; }
`;
if (!document.getElementById("css-s-02")) document.head.insertAdjacentHTML("beforeend", `<style id="css-s-02">${CSS}</style>`);
const DO_LIMIT = 5; // ppm 이하면 산소 공급을 맨 위로 (시안 문구 기준)

export default async function render(el, screen, { APIS, call, t }) {
  const st = ui.getState();
  const farmId = st.farmId, date = ui.today();
  const guest = ui.isGuest();
  let oxygen = "";

  const res = await call(APIS.tasks, { query: { farm_id: String(farmId), date } }).catch(() => null);
  const live = res && !res.mock && Array.isArray(res.data?.tasks) && res.data.tasks.length;
  const level = live ? res.data.alert_level : "주의보";

  // 그룹 만들기: API 항목은 제목으로 시안 그룹에 나누고, 맞는 그룹이 없으면 '할 일'로 모은다
  let groups;
  if (live) {
    const pick = (title) => /사료/.test(title) ? "feed" : /산소|발전|설비|정전/.test(title) ? "oxy" : /밀도|격리|스트레스|면역|질병/.test(title) ? "dis" : "chk";
    groups = EXAMPLE_GROUPS.map((g) => ({ ...g, items: [] }));
    for (const x of res.data.tasks) groups.find((g) => g.key === pick(x.title)).items.push({ id: x.task_id, live: true, titleText: x.title, reasonText: x.reason, source: x.source, done: !!x.done, oxygen: /산소/.test(x.title) });
    groups = groups.filter((g) => g.items.length);
  } else {
    const saved = JSON.parse(localStorage.getItem("gh.todo." + date) || "{}");
    groups = EXAMPLE_GROUPS.map((g) => ({ ...g, items: g.items.map((i) => ({ ...i, done: !!saved[i.id] })) }));
  }

  const body = ui.page(el, { top: ui.topBar({ title: t("page_title", "오늘 할 일"), right: `<span class="fx-note">${ui.esc(dateLabel(date))}</span>` }), tab: "home", cls: "s02" });

  const all = () => groups.flatMap((g) => g.items);
  const titleOf = (i) => i.live ? i.titleText : t(i.title[0], i.title[1]);
  const reasonOf = (i) => i.live ? i.reasonText : t(i.reason[0], i.reason[1]);

  function draw() {
    const items = all(), doneN = items.filter((i) => i.done).length;
    const low = oxygen !== "" && Number(oxygen) <= DO_LIMIT;
    // 용존산소가 낮으면 산소 항목을 맨 위로
    const ordered = low ? [...groups].sort((a, b) => (b.items.some((i) => i.oxygen) ? 1 : 0) - (a.items.some((i) => i.oxygen) ? 1 : 0)) : groups;
    body.innerHTML = `
      ${ui.card(`<div style="display:flex;justify-content:space-between;align-items:center">${ui.badge(t("level_badge", "고수온 {level}").replace("{level}", level), ui.alertClass(level) === "pre" ? "" : "warn")}<span class="prog num">${ui.esc(t("progress", "{done} / {total} 완료").replace("{done}", doneN).replace("{total}", items.length))}</span></div>
        <b class="h">${ui.esc(t("summary", "{level} 단계에 맞는 할 일만 보여 줘요").replace("{level}", level))}</b>
        <p class="basis">${ui.esc(t("basis", "기준: 해양수산부 고수온 관리요령 [문서 위치]"))}</p>`, "s02-card s02-sum")}
      ${ui.card(`<div class="s02-head"><b>${ui.esc(t("do_title", "용존산소 입력"))}</b><span>${ui.esc(t("do_hint", "5ppm 이하면 산소 공급이 맨 위로 가요"))}</span></div>
        <div class="row"><input id="do" type="number" value="${ui.esc(oxygen)}" placeholder="${ui.esc(t("do_ph", "예: 6.2"))}" inputmode="decimal" step="0.1" min="0" aria-label="${ui.esc(t("do_title", "용존산소 입력"))}"><span class="unit">ppm</span></div>
        <div class="fx-chips"><button class="fx-chip" data-demo="4.5">${ui.esc(t("demo_low", "시연: 4.5ppm"))}</button><button class="fx-chip" data-demo="6.2">${ui.esc(t("demo_ok", "시연: 6.2ppm"))}</button></div>`, "s02-card s02-do")}
      ${ordered.map((g) => ui.card(`<div class="s02-head"><b>${ui.esc(t(g.title[0], g.title[1]))}</b>${g.note[0] ? `<span>${ui.esc(t(g.note[0], g.note[1]))}</span>` : ""}</div>
        ${g.items.map((i) => `<div class="s02-item"><span class="t"><b>${ui.esc(titleOf(i))}</b><small>${ui.esc(reasonOf(i))}${i.source ? ` · ${ui.esc(t("source", "출처"))}: ${ui.esc(i.source)}` : ""}</small>
          <button class="fx-link small s02-why" data-why>${ui.esc(t("why", "근거 보기"))}</button></span>
          <button class="fx-tick" aria-pressed="${!!i.done}" aria-label="${ui.esc(titleOf(i))}" data-id="${i.id}"><span>${ui.icon("check", { size: 14 })}</span></button></div>`).join("")}`, "s02-card")).join("")}
      <p class="s02-foot">${ui.esc(t("foot", "체크하면 오늘 날짜로 기록돼요. 말로 \"사료 중단했어\"라고 해도 체크돼요."))}</p>`;

    const inp = body.querySelector("#do");
    inp.onchange = () => setOxygen(inp.value);
    body.querySelectorAll("[data-demo]").forEach((b) => (b.onclick = () => setOxygen(b.dataset.demo)));
    body.querySelectorAll(".fx-tick").forEach((b) => (b.onclick = () => toggle(b.dataset.id)));
    // IA: 항목별 [근거] → S-17 자주 묻는 질문 (오늘 할 일 묶음)
    body.querySelectorAll("[data-why]").forEach((b) => (b.onclick = () => ui.go("/s-17", { cat: "todo" })));
  }

  function setOxygen(v) {
    oxygen = v;
    draw();
    if (v !== "" && Number(v) <= DO_LIMIT) ui.snackbar(t("do_warn", "용존산소 {v}ppm · 산소 공급을 먼저 해 주세요").replace("{v}", v));
  }

  async function toggle(id) {
    if (guest) { ui.guestGate(t); return; }
    const item = all().find((i) => String(i.id) === String(id));
    if (!item) return;
    const set = async (done) => {
      item.done = done;
      if (item.live) {
        await call(APIS.task_check, { body: { farm_id: farmId, task_id: Number(item.id), date, done } }).catch(() => ui.snackbar(t("save_fail", "저장하지 못했어요. 다시 눌러 주세요")));
      } else {
        const saved = JSON.parse(localStorage.getItem("gh.todo." + date) || "{}");
        saved[item.id] = done; localStorage.setItem("gh.todo." + date, JSON.stringify(saved));
      }
      draw();
    };
    await set(!item.done);
    if (item.done) ui.snackbar(t("checked", "'{title}'을 체크했어요").replace("{title}", titleOf(item)), { action: t("undo", "되돌리기"), onAction: () => set(false), ms: 5000 });
  }

  draw();
}

function dateLabel(d) {
  const x = new Date(d + "T00:00:00+09:00");
  return `${x.getMonth() + 1}월 ${x.getDate()}일 (${"일월화수목금토"[x.getDay()]})`;
}
