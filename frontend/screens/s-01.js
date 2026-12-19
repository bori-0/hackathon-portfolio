// '홈' 화면 (S-01, /) — 특보 카드(지역·수온·단계), 오늘 할 일, 출하 판단 입구. 피그마: 06 홈 · 05 게스트 홈 · 16 로딩
// 상태: 기본 · 어장 선택 열림 · 신고 기한 카드(폐사 기록이 있을 때) · 게스트(스티키 배너 + 예시) · 불러오는 중 · 연결이 느릴 때
// 쓰는 API: status, tasks, task_check — 실패하면 시안의 예시 값을 '예시'로 표시한다 (N-01)
import * as ui from "../components/ui.js";

const TH = { 예비특보: 25, 주의보: 28 }; // CLAUDE.md 기준 (경보 = 28℃ 3일 이상)
const EXAMPLE = { region: "서귀포 연안", water_temp: 19.3, alert_level: "주의보" }; // 시안 예시 값
// 시안(06 홈) 히어로: 지역은 맨 위 한 줄('지역 · 내 위치 해수 온도'), 수온 숫자 88 · 남은 온도는 굵게
const CSS = `
.s01 .fx-hero { padding: 18px 16px 14px; }
.s01 .fx-hero .title { margin-bottom: 6px; }
.s01 .fx-hero .temp { font-size: 88px; letter-spacing: -3px; margin-top: 4px; }
.s01 .fx-hero .temp sup { font-size: 30px; top: 8px; margin-left: 6px; }
.s01 .fx-hero .gap b { font-weight: 800; }
`;
if (!document.getElementById("css-s-01")) document.head.insertAdjacentHTML("beforeend", `<style id="css-s-01">${CSS}</style>`);

export default async function render(el, screen, { APIS, call, t }) {
  const st = ui.getState();
  const guest = ui.isGuest();
  let menuOpen = false;

  // 불러오는 중 (16 · 플로우 · 로딩)
  ui.page(el, { cls: "center" });
  el.querySelector(".fx-body").innerHTML = loadingView(t);

  const slow = setTimeout(() => { if (!done) showSlow(); }, 6000);
  let done = false;
  const [status, tasks] = await Promise.all([
    call(APIS.status, { query: { farm_id: String(st.farmId), ...(ui.demoDate() ? { date: ui.demoDate() } : {}) } }).catch(() => null),
    call(APIS.tasks, { query: { farm_id: String(st.farmId), date: ui.today() } }).catch(() => null),
  ]);
  done = true; clearTimeout(slow);

  const live = status && !status.mock && typeof status.data?.water_temp === "number" && status.data.alert_level !== "확인 필요";
  const s = live ? status.data : EXAMPLE;
  const isExample = guest || !live;
  const todo = tasks && !tasks.mock && Array.isArray(tasks.data?.tasks) ? tasks.data : null;

  function showSlow() {
    const b = el.querySelector(".fx-body");
    if (!b) return;
    b.style.gap = "12px";
    b.innerHTML = `<div class="fx-listen" style="padding:200px 0 12px;gap:8px">
      <img src="assets/ui/common/flatfish-photo.webp" alt="" width="200" height="44" style="object-fit:fill;margin-bottom:24px">
      <h1 class="fx-h2" style="font-weight:800">${ui.esc(t("slow_title", "연결이 느려요"))}</h1>
      <p class="fx-note" style="max-width:270px;word-break:keep-all">${ui.esc(t("slow_desc", "장담이 열심히 헤엄치고 있어요. 조금만 더 기다리거나 다시 시도해 주세요."))}</p>
      ${dots()}</div>
      ${ui.card(`<b style="font-size:15px">${ui.esc(t("slow_card_title", "기다리는 동안 이건 바로 쓸 수 있어요"))}</b><p class="fx-note" style="font-size:13px">${ui.esc(t("slow_card_desc", "오늘 할 일과 신고 안내는 저장해 둔 기본 목록으로 볼 수 있어요. 수온은 마지막으로 받은 값이에요."))}</p>`).replace('class="fx-card ', 'style="gap:6px;padding:18px 20px;text-align:left" class="fx-card ')}
      ${ui.btn(t("slow_todo", "저장된 오늘 할 일 보기"), { kind: "secondary", attrs: 'data-go="/s-02" style="border-radius:var(--radius-pill);border-color:var(--color-border-strong)"' })}
      ${ui.btn(t("slow_retry", "다시 시도"), { attrs: 'id="retry" style="border-radius:var(--radius-pill)"' })}`;
    ui.bind(b);
    b.querySelector("#retry").onclick = () => ui.go("/");
  }

  draw();

  function draw() {
    const farm = ui.currentFarm();
    const state = ui.getState();
    const farms = state.farms;
    const right = `${ui.iconBtn("search", t("search_label", "검색"), 'data-go="/s-16"')}${ui.iconBtn("tank", t("tank_label", "수조 정보"), 'data-go="/s-14"')}<button class="fx-icon-btn" id="bell" aria-label="${ui.esc(t("notif_label", "알림, 새 알림 있음"))}">${ui.icon("bell")}<span class="dot"></span></button>`;
    const banner = guest ? ui.stickyBanner(t("guest_banner", "게스트 모드는 예시로 표시돼요"), t("guest_signup", "가입하기"), "/a-04") : "";
    // 상단 바 + (게스트) 고정 배너를 한 덩어리로 위에 붙인다
    const top = `<div style="position:sticky;top:0;z-index:6;background:var(--color-bg)"><header class="fx-top" style="position:relative">
      <button class="fx-farm" id="farmBtn" aria-expanded="${menuOpen}" aria-haspopup="listbox">${ui.esc(farm.name)} ${ui.icon(menuOpen ? "chevU" : "chevD", { size: 18 })}</button>
      <span style="flex:1"></span><div class="fx-top-right">${right}</div>
      ${menuOpen ? farmMenu(farms, farm, t) : ""}</header>${banner.replace('class="fx-sticky"', 'class="fx-sticky" style="position:static;margin:0 var(--space-page-x);min-height:40px;padding:0 16px"').replace('class="fx-link"', 'class="fx-link" style="text-decoration:none;font-weight:700"')}</div>`; // 시안: 게스트 배너는 카드 폭(좌우 16) · 높이 40 · '가입하기' 밑줄 없음
    const body = ui.page(el, { top, tab: "home", cls: "s01" });

    const parts = [];
    // 신고 기한 카드 — 폐사 기록이 있을 때만
    const dead = (state.records || []).filter((r) => r.kind === "폐사");
    if (dead.length && !guest) {
      const d = ui.dday(state.reports?.endDate, 10);
      parts.push(`<section class="fx-card" style="padding:20px 20px 16px;gap:4px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">${ui.badge(t("report_tag", "피해 신고"), "warn")}<span class="muted" style="font-size:13px">${ui.esc(t("report_only", "피해 기록이 있을 때만 보여요"))}</span></div>
        <b style="font-size:16px;font-weight:700;margin-top:10px">${ui.esc(t("report_left", "신고 남은 기한"))}</b>
        <p style="display:flex;align-items:baseline;gap:4px"><span class="fx-dday" style="line-height:1.15">${d == null ? "[0]" : Math.max(d, 0)}</span><span class="muted" style="font-size:15px">${ui.esc(t("report_days", "일"))}</span>${d == null ? `<span style="margin-left:6px;align-self:center">${ui.needsCheck(t("needs_check", "확인 필요"))}</span>` : ""}</p>
        ${ui.btn(t("report_cta", "신고 안내 보기"), { attrs: 'data-go="/s-09" style="min-height:44px;border-radius:var(--radius-pill);font-size:16px;margin-top:10px"' })}
      </section>`);
    }

    // 히어로 (수온)
    const temp = Number(s.water_temp);
    const level = s.alert_level;
    // 예시 값(19.3°C · 주의보)은 시안 문구대로 '주의보 기준 28°C까지'를 보여 준다
    const next = !live ? ["주의보", TH.주의보] : temp < TH.예비특보 ? ["예비특보", TH.예비특보] : temp < TH.주의보 ? ["주의보", TH.주의보] : null;
    // 남은 온도(예: 8.7°C)만 굵게 — 문구는 copy 그대로, {gap} 자리만 <b>로 감싼다
    const gapHtml = next
      ? ui.esc(t("temp_remaining", "{level} 기준 {threshold}°C까지 {gap}°C 남았어요").replace("{level}", next[0]).replace("{threshold}", next[1]))
        .replace(/\{gap\}(°C)?/, (m, u) => `<b>${(next[1] - temp).toFixed(1)}${u || ""}</b>`)
      : ui.esc(t("temp_over", "주의보 기준 28°C를 넘었어요"));
    const checked = live && s.checked_at ? new Date(s.checked_at) : null;
    const stale = checked && !ui.demoDate() && Date.now() - checked.getTime() > 3 * 3600e3;
    parts.push(`<section class="fx-hero" role="group" aria-label="${ui.esc(`${s.region} ${temp}°C`)}">
      <div class="label">${ui.icon("thermo", { size: 18 })}${ui.esc(s.region)} · ${ui.esc(t("hero_label", "내 위치 해수 온도"))}</div>
      <h1 class="title">${ui.esc(t("hero_title_1", "오늘 바다 수온은"))}<br>${ui.esc(t("hero_title_2", "어떨까요?"))}</h1>
      <div class="temp">${temp.toFixed(1)}<sup>°C</sup></div>
      <p class="gap">${gapHtml}</p>
      ${stale ? `<p class="stale">${ui.esc(t("stale", "마지막 값 · 기준 시각"))} ${checked.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })} <button class="fx-link on-dark" data-go="/">${ui.esc(t("retry", "다시 시도"))}</button></p>` : ""}
      <button class="cta" data-go="/s-26">${ui.esc(t("region_check", "지역별 수온 확인"))}${ui.icon("chevR", { size: 20 })}</button>
      <p class="caption">${ui.esc(isExample ? t("example_caption", "예시 데이터 · 실시간 관측값 아님") : `${t("source_label", "출처")}: ${s.source || ""}`)}</p>
    </section>`);

    // 특보 단계 바
    parts.push(ui.ALERT_LEVELS.includes(level) ? ui.stageBar(level)
      : `<div class="fx-box-note">${ui.esc(t("alert_none", "현재 특보 없음"))} · ${temp.toFixed(1)}°C</div>`);

    // 오늘 할 일 (접힘 기본 · 전체 보기 → S-02)
    const total = todo ? todo.total : 5;
    const doneN = todo ? todo.done_count : 0;
    parts.push(`<section class="fx-card" aria-labelledby="todoT">
      <div class="fx-todo-head"><h2 class="fx-h2" id="todoT">${ui.esc(t("todo_title", "오늘 할 일"))}</h2>
        <button class="fx-link" data-go="/s-02" aria-expanded="false">${ui.esc(t("todo_expand", "전체 보기"))}${ui.icon("chevD", { size: 16 })}</button></div>
      <div class="fx-todo-prog"><div class="fx-progress" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${doneN}"><span style="width:${total ? (doneN / total) * 100 : 0}%"></span></div>
        <b>${ui.esc(t("todo_progress", "완료 {done} / {total}").replace("{done}", doneN).replace("{total}", total))}</b></div>
    </section>`);

    // 출하 판단 CTA
    const hasTank = (farm.tanks || 0) > 0;
    parts.push(hasTank
      ? `<button class="fx-harvest" data-go="/s-03"><span class="fx-tile">${ui.icon("scale")}</span><span class="t"><b>${ui.esc(t("harvest_title", "지금 출하할까, 더 키울까?"))}</b><small>${ui.esc(t("harvest_desc", "가격을 넣으면 손익 기준선을 보여 줘요"))}</small></span>${ui.icon("chevR", { size: 20 })}</button>`
      : `<button class="fx-harvest" data-go="/s-14"><span class="fx-tile">${ui.icon("scale")}</span><span class="t"><b>${ui.esc(t("harvest_no_tank", "수조 정보를 입력하면 계산할 수 있어요"))}</b><small>${ui.esc(t("harvest_no_tank_cta", "입력하기"))}</small></span>${ui.icon("chevR", { size: 20 })}</button>`);

    body.innerHTML = parts.join("");
    ui.bind(el);

    el.querySelector("#farmBtn").onclick = () => { menuOpen = !menuOpen; draw(); };
    el.querySelector("#bell").onclick = () => ui.snackbar(t("notif_soon", "알림 목록은 준비 중이에요"));
    el.querySelectorAll("[data-farm]").forEach((b) => (b.onclick = () => { ui.setState({ farmId: Number(b.dataset.farm) }); menuOpen = false; draw(); }));
    el.querySelector("#addFarm")?.addEventListener("click", () => ui.go("/s-25", { mode: "add" }));
  }
}

function farmMenu(farms, cur, t) {
  return `<div class="fx-farm-menu" style="left:16px;right:72px;top:54px;padding:8px 8px 4px" role="listbox" aria-label="${ui.esc(t("farm_menu", "어장 선택"))}">
    <div class="cap">${ui.esc(t("farm_count", "내 어장 {n}곳").replace("{n}", farms.length))}</div>
    ${farms.map((f) => `<button class="fx-farm-opt ${f.id === cur.id ? "on" : ""}" role="option" aria-selected="${f.id === cur.id}" data-farm="${f.id}">
      <span class="av">${ui.esc(f.name.slice(0, 1))}</span><span class="t"><b>${ui.esc(f.name)}</b><small>${ui.esc(f.addr)} · ${ui.esc(t("farm_tanks", "수조 {n}개").replace("{n}", f.tanks))}</small></span>
      ${f.id === cur.id ? ui.icon("check", { size: 20, cls: "chev" }) : ""}</button>`).join("")}
    <div style="border-top:1px solid var(--color-border);margin:4px 2px 0"><button class="fx-link" id="addFarm" style="padding:0 10px;font-size:15px;gap:6px">${ui.icon("plus", { size: 18 })}${ui.esc(t("farm_add", "어장 추가"))}</button></div>
  </div>`;
}

function loadingView(t) {
  return `<div class="fx-listen" style="padding-top:200px;gap:8px" role="status">
    <img src="assets/ui/common/flatfish-photo.webp" alt="" width="270" style="max-width:72%;margin-bottom:16px">
    <h1 class="fx-h2" style="font-weight:800">${ui.esc(t("loading_title", "불러오는 중이에요"))}</h1>
    <p class="fx-note">${ui.esc(t("loading_desc", "장담이 수온 정보를 가지러 갔어요"))}</p>
    ${dots()}</div>`;
}

// 기다림 표시 점 3개 (가운데 점이 진함)
function dots() {
  const d = (o) => `<span style="width:6px;height:6px;border-radius:50%;background:var(--color-text);opacity:${o}"></span>`;
  return `<span aria-hidden="true" style="display:flex;gap:6px;margin-top:10px">${d(.45)}${d(1)}${d(.45)}</span>`;
}
