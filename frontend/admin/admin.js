// 관리자 화면 IA 초안 (기관·운영진 전용). 문구·구조는 ia.json, 이 파일은 그리기만
// 수온은 관리자 API(/api/admin/water, X-Admin-Pin)에서. 연결 안 되면 ia.json 스냅샷
import { API_BASE } from "../api.js";
import { renderViz, renderData, alertCalendar } from "./viz.js";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const IA = await (await fetch("ia.json")).json();
const WATER = IA.screens.find((x) => x.id === "water");
const ICON = { ok: "✓", calc: "△", missing: "✕" };
const badge = (st) => `<span class="badge ${st}">${ICON[st]} ${esc(IA.status_labels[st])}</span>`;
const PIN_KEY = "gwangeohae-admin-pin"; // 탭을 닫으면 지워짐 (sessionStorage)

$("#title").textContent = IA.title;
$("#audience").textContent = IA.audience;
$("#draft").textContent = IA.draft;

// ---------- 관리자 API ----------
let live = null, liveErr = "";

async function adminGet(path) {
  const pin = sessionStorage.getItem(PIN_KEY) || "";
  const res = await fetch(API_BASE + path, { headers: { "X-Admin-Pin": pin } });
  if (!res.ok) {
    let msg = `오류 ${res.status}`;
    try { msg = (await res.json()).detail || msg; } catch { /* 글이 아님 */ }
    throw new Error(msg);
  }
  return res.json();
}

// 어가 기록 통계 (관리자 통계 API). 지금은 시연용 가상 어가만 (data=demo)
let stats = null, statsErr = "";
async function loadStats() {
  try { stats = await adminGet("/api/admin/stats?data=demo"); statsErr = ""; }
  catch (e) { stats = null; statsErr = e.message; }
}
const vizHtml = (v) => (v ? renderData(v, stats) ?? renderViz(v) : "");
const demoBanner = () => (stats?.data === "demo" ? `<div class="demo-banner">⚠ ${esc(IA.demo_banner)} · 셈: 동의 어가 ${stats.farms.counted}곳 / 전체 ${stats.farms.total}곳</div>` : "");

async function loadLive() {
  try { live = await adminGet("/api/admin/water"); liveErr = ""; }
  catch (e) { live = null; liveErr = e.message; }
  // PIN을 켠 서버에서만 PIN 칸을 보여 줌 (시안 단계는 PIN 없이 열림)
  const box = $(".adm-pin"); if (box) box.hidden = !/PIN/.test(liveErr);
}

// ---------- 내보내기 (기관이 따로 쓰도록 CSV·JSON 내려받기) ----------
const EX = IA.export;
// 버튼: data-exp에 API 조건을 넣어 두고, 누르면 PIN 머리글을 붙여 받아서 파일로 저장
const expBtn = (q, label = EX.button) => (live
  ? `<button type="button" class="exp" data-exp="${esc(new URLSearchParams(q))}"><span class="ic" aria-hidden="true">⤓</span> ${esc(label)}</button>`
  : `<button type="button" class="exp" disabled title="${esc(dataLabel())}"><span class="ic" aria-hidden="true">⤓</span> ${esc(label)}</button>`);
const expOff = () => `<button type="button" class="exp" disabled title="${esc(EX.off_tip)}"><span class="ic" aria-hidden="true">⤓</span> ${esc(EX.off)}</button>`;

async function download(btn) {
  const q = new URLSearchParams(btn.dataset.exp);
  const pin = sessionStorage.getItem(PIN_KEY) || "";
  const old = btn.textContent; btn.disabled = true;
  try {
    const res = await fetch(`${API_BASE}/api/admin/water/export?${q}`, { headers: { "X-Admin-Pin": pin } });
    if (!res.ok) { let m = `오류 ${res.status}`; try { m = (await res.json()).detail || m; } catch { /* 글 아님 */ } throw new Error(m); }
    const blob = await res.blob();
    const day = new Date().toLocaleDateString("sv").replaceAll("-", "");
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob),
      download: `gwangeohae_water_${q.get("kind")}_${q.get("station_code") || "all"}_${day}.${q.get("format") || "csv"}` });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    btn.textContent = `✓ ${EX.done}`;
  } catch (e) { btn.textContent = `✕ ${EX.fail} (${e.message})`; }
  setTimeout(() => { btn.textContent = old; btn.disabled = false; }, 2500);
}
document.addEventListener("click", (e) => { const b = e.target.closest("button.exp[data-exp]"); if (b) download(b); });

function pinBar() {
  const box = document.createElement("form");
  box.className = "adm-pin";
  box.innerHTML = `<input type="password" autocomplete="off" placeholder="${esc(IA.pin.label)}" aria-label="${esc(IA.pin.label)}">
    <button>${esc(IA.pin.button)}</button>`;
  box.addEventListener("submit", async (e) => {
    e.preventDefault();
    sessionStorage.setItem(PIN_KEY, box.querySelector("input").value.trim());
    box.querySelector("input").value = "";
    await loadLive(); render();
  });
  $(".adm-bar").insertBefore(box, $("#draft"));
}

// 화면에 쓰는 관측소 줄 (API 또는 스냅샷)
function stationRows() {
  if (live) {
    const where = Object.fromEntries(WATER.stations.map((s) => [s.code, s.where]));
    return live.stations.map((s) => ({ code: s.station_code, name: s.station_name, where: where[s.station_code] || "",
      temp: s.water_temp, level: s.alert_level, since: s.alert_since, farms: s.farm_count }));
  }
  return WATER.stations.map((s) => ({ code: s.code, name: s.name, where: s.where, temp: s.temp, level: s.level, since: null, farms: null }));
}
const dataLabel = () => (live ? `${IA.pin.ok} · ${(live.checked_at || "").replace("T", " ").slice(0, 16)}`
  : `${IA.pin.fallback} (${liveErr})`);


// ---------- 제주 지도 (디자인 그림 + 실시간 글상자) ----------
// 그림: 디자인 S-01 jeju-map.webp (1448×891). 그림에 예시 수온·시각이 박혀 있어서, 그 자리를 모두 화면 요소로 덮는다
//  - 제주·성산포·모슬포·서귀포: 그림 속 핀 그대로 + 글상자를 실시간 값으로 덮기
//  - 서제주·중문(우리 관측소 아님): 범례·출처 카드로 덮기, 추자도는 왼쪽 위 바다에 따로
const MAP_W = 1448, MAP_H = 891;
const BOX = { // 그림 속 글상자 자리 (px, 여유 4px)
  DT_0004: [480, 166, 668, 228], DT_0022: [1102, 212, 1316, 276], DT_0023: [171, 712, 384, 774], DT_0010: [820, 674, 1035, 737],
};
const CHUJA = [60, 96, 360, 196], HEAD = [398, 8, 1004, 74], LEGEND = [30, 380, 300, 520], SOURCE = [492, 650, 716, 796];
const pct = ([x0, y0, x1, y1]) => `left:${(x0 / MAP_W) * 100}%;top:${(y0 / MAP_H) * 100}%;width:${((x1 - x0) / MAP_W) * 100}%;height:${((y1 - y0) / MAP_H) * 100}%`;

function jejuMap() {
  const rows = stationRows();
  const t = (r) => (r.temp == null ? "—" : r.temp.toFixed(1) + "℃");
  const UP = ["DT_0004", "DT_0022", "DT_0021"]; // 핀이 글상자 아래에 있는 곳은 단계 표시를 위로
  const label = (r, box) => `<button class="mx-label${UP.includes(r.code) ? " mx-up" : ""}" style="${pct(box)}" data-code="${esc(r.code)}" aria-label="${esc(r.name)} ${t(r)} ${esc(r.level)}">
      <span class="mx-name">${esc(r.name)}</span> <span class="mx-temp">${t(r)}</span>
      <span class="mx-lv lv-${esc(r.level)}">${esc(r.level)}</span></button>`;
  const chuja = rows.find((r) => r.code === "DT_0021");
  const when = live ? (live.checked_at || "").replace("T", " ").slice(0, 16) + " 관측" : IA.pin.fallback;
  return `<div class="card map-card"><div class="mx">
      <img src="../assets/ui/s-01/jeju-map.webp" alt="제주도 지도" draggable="false">
      <div class="mx-head" style="${pct(HEAD)}"><b>🌡 ${esc(IA.map.title)}</b><span>${esc(when)}</span></div>
      ${rows.filter((r) => BOX[r.code]).map((r) => label(r, BOX[r.code])).join("")}
      ${chuja ? label(chuja, CHUJA) : ""}
      <div class="mx-far-note" style="${pct([60, 200, 360, 236])}">↑ ${esc(IA.map.chuja)}</div>
      <div class="mx-card" style="${pct(LEGEND)}"><b>특보 단계</b>
        <span class="mx-lv lv-없음">없음</span><span class="mx-lv lv-예비특보">예비특보</span><span class="mx-lv lv-주의보">주의보</span><span class="mx-lv lv-경보">경보</span></div>
      <div class="mx-card mx-src" style="${pct(SOURCE)}">출처<br>국립해양조사원<br>조위관측소</div>
    </div>
    <div class="map-foot"><span class="src">그림: 디자인 S-01 지도 · 수온 글상자는 실시간 값 (그림 속 예시 숫자는 쓰지 않음)</span><a href="#water">${esc(IA.map.more)}</a></div></div>`;
}

function bindMap() {
  const tip = $("#tip"); const by = Object.fromEntries(stationRows().map((r) => [r.code, r]));
  document.querySelectorAll(".mx-label").forEach((g) => {
    const show = (e) => { const r = by[g.dataset.code];
      tip.innerHTML = `<b>${esc(r.name)}</b> (${esc(r.code)})<br>수온 ${r.temp == null ? "—" : r.temp.toFixed(1) + "℃"} · ${esc(r.level)}${r.since ? `<br>${esc(r.since)}부터` : ""}${r.farms == null ? "" : `<br>관할 어가 ${r.farms}곳`}`;
      const b = g.getBoundingClientRect(); tip.hidden = false;
      tip.style.left = (e?.clientX ?? b.right) + 14 + "px"; tip.style.top = (e?.clientY ?? b.top) + 14 + "px"; };
    g.addEventListener("mousemove", show); g.addEventListener("focus", () => show());
    g.addEventListener("mouseleave", () => (tip.hidden = true)); g.addEventListener("blur", () => (tip.hidden = true));
  });
}

// ---------- 화면 조각 ----------
function nav(cur) {
  $("#nav").innerHTML = IA.groups.map((g) =>
    `<h4>${esc(g.label)}</h4>` + IA.screens.filter((s) => s.group === g.id).map((s) =>
      `<a href="#${s.id}" class="${s.id === cur ? "on" : ""}"><small>${esc(s.code)}</small>${esc(s.label)}</a>`).join("")).join("");
}

function head(s) {
  return `<div class="adm-head"><div class="code">${esc(s.code)}</div><h1>${esc(s.label)}</h1>
    <p class="q">${esc(s.question)}</p>${s.org ? `<span class="org">보는 곳: ${esc(s.org)}</span>` : ""}</div>`;
}
const legend = () => `<div class="legend">${["ok", "calc", "missing"].map(badge).join("")}</div>`;
const need = (n) => (n ? `<div class="need">필요: ${esc(n)}</div>` : "");

function kpiValue(k) {
  const rows = stationRows();
  if (k.live === "alert_count") return `${rows.filter((r) => !["없음", "확인 필요"].includes(r.level)).length} / ${rows.length}`;
  if (k.live === "consent") return stats ? `${stats.consent["동의"]} / ${stats.farms.total}` : null;
  if (k.live === "max_temp") {
    const t = rows.filter((r) => r.temp != null).sort((a, b) => b.temp - a.temp)[0];
    return t ? `${t.temp.toFixed(1)}℃` : null;
  }
  return k.value;
}

const RANK = { "경보": 4, "주의보": 3, "예비특보": 2, "없음": 1, "확인 필요": 0 };
function attention() {
  const rows = stationRows().slice().sort((a, b) => (RANK[b.level] ?? 0) - (RANK[a.level] ?? 0) || (b.temp ?? -99) - (a.temp ?? -99));
  return `<ol class="attn">${rows.map((r) => `<li><span class="attn-n">${esc(r.name)}</span>
    <span class="mx-lv lv-${esc(r.level)}">${esc(r.level)}</span><span class="attn-t">${r.temp == null ? "—" : r.temp.toFixed(1) + "℃"}</span>
    <span class="muted">${r.since ? esc(r.since) + "부터" : ""}</span></li>`).join("")}</ol>
    <div class="src">${rows.every((r) => r.level === "없음") ? "지금은 특보 중인 권역이 없어요 · " : ""}${esc(dataLabel())}</div>`;
}

function overview(s) {
  const kpis = s.kpis.map((k) => {
    const v = kpiValue(k);
    const note = k.live === "max_temp" && v ? stationRows().filter((r) => r.temp != null).sort((a, b) => b.temp - a.temp)[0].name
      : k.live === "consent" && v ? "시연용 가상 어가 (동의 / 전체)" : k.note;
    return `<div class="card kpi"><div class="lb">${esc(k.label)}</div>
      <div class="v ${v == null ? "empty" : ""}">${v == null ? "연결 전" : esc(v)}</div>${badge(k.status)}<div class="nt">${esc(note)}</div></div>`;
  }).join("");
  const blocks = s.blocks.map((b) => `<div class="card metric"><h3>${esc(b.title)}</h3>${badge(b.status)}<div class="form">${esc(b.form)}</div>
    ${b.live === "attention" ? attention() : `<div class="wire">${esc(b.form)}</div>`}</div>`).join("");
  return head(s) + legend() + `<div class="kpis">${kpis}</div>` + jejuMap() + `<div class="grid2" style="margin-top:12px">${blocks}</div>` + stationTable();
}

function stationTable() {
  const rows = stationRows().map((st) => `<tr><td>${esc(st.name)} <span class="muted">(${esc(st.where)})</span></td><td>${esc(st.code)}</td>
    <td class="num">${st.temp == null ? "—" : st.temp.toFixed(1) + "℃"}</td>
    <td><span class="lv lv-${esc(st.level)}">${esc(st.level)}</span>${st.since ? ` <span class="muted">${esc(st.since)}부터</span>` : ""}</td>
    <td class="num">${st.farms == null ? "—" : st.farms}</td></tr>`).join("");
  return `<div class="sec-row"><h2 class="sec">관측소 수온</h2>
    <span class="exps">${expBtn({ kind: "stations" }, "CSV")}${expBtn({ kind: "stations", format: "json" }, "JSON")}</span></div>
    <p class="src ${live ? "" : "warn"}">${esc(dataLabel())}</p>
    <table class="t"><thead><tr><th>관측소</th><th>코드</th><th style="text-align:right">수온</th><th>특보 단계</th><th style="text-align:right">관할 어가</th></tr></thead>
    <tbody>${rows}</tbody></table>
    <div class="src">출처: ${esc(live ? live.source : WATER.source)}</div>`;
}

function water(s) {
  const opts = (live ? live.stations.map((x) => `<option value="${esc(x.station_code)}">${esc(x.station_name)} — ${esc(IA.trend_live_label)}</option>`).join("") : "")
    + `<option value="example">${esc(IA.trend_example_label)}</option>`;
  return head(s) + `<div class="sec-row"><h2 class="sec">관측소별 특보 단계 달력 (실데이터)</h2>
    <span class="exps">${expBtn({ kind: "daily", days: 30 }, "30일 CSV")}</span></div><div class="card" id="cal"><p class="src">불러오는 중…</p></div>
    <div class="src">칸 하나 = 하루. 칸에 마우스를 올리면 그날 하루 최고 수온 · 단계 · 표로는 아래 '관측소 수온'과 추이 그래프</div>` + stationTable() + `<h2 class="sec">${esc(s.trend.title)}</h2>
    <div class="filters"><select id="trendSel" aria-label="관측소">${opts}</select><span id="trendExp"></span></div>
    <div class="card chart" id="chart"></div>`;
}

function metrics(s) {
  const cards = s.metrics.map((m) => `<div class="card metric${["multiples", "heat"].includes(m.viz?.type) ? " wide" : ""}"><h3>${esc(m.label)}</h3>${badge(m.status)}
    <div class="form">${esc(m.form)}</div>${m.viz ? vizHtml(m.viz) : `<div class="wire">${esc(m.form)}</div>`}
    <div class="tb">쓰는 표: ${esc(m.tables)}</div>${need(m.need)}<div class="exps">${expOff()}</div></div>`).join("");
  return head(s) + demoBanner() + legend() + `<div class="grid2">${cards}</div>`;
}

function rules(s) {
  const cards = s.rules.map((r) => `<div class="card metric rule"><h3>${esc(r.label)}</h3>${badge(r.status)}
    <p class="tb" style="font-size:14px">${esc(r.text)}</p>${vizHtml(r.viz)}${need(r.need)}</div>`).join("");
  return head(s) + (s.rules.some((r) => r.viz?.stat) ? demoBanner() : "") + legend() + (s.live ? opsLive() : "") + `<div class="grid2">${cards}</div>` +
    `<p class="src">${esc(IA.needs_title)} — <a href="${esc(IA.doc_link)}" target="_blank" rel="noopener">${esc(IA.doc_label)}</a></p>`;
}

function opsLive() { // 운영: 관측소별 마지막 관측과 늦음 (실데이터)
  const now = Date.now();
  const rows = (live ? live.stations : []).map((x) => {
    const h = x.checked_at ? (now - new Date(x.checked_at).getTime()) / 36e5 : null;
    const st = h == null ? "모름" : h > 24 ? "갱신 늦음" : h > 2 ? "조금 늦음" : "정상";
    return `<tr><td>${esc(x.station_name)}</td><td>${esc(x.station_code)}</td><td>${esc((x.checked_at || "—").replace("T", " ").slice(0, 16))}</td>
      <td class="num">${h == null ? "—" : h.toFixed(1) + "시간 전"}</td><td><span class="badge ${st === "정상" ? "ok" : st === "모름" ? "missing" : "calc"}">${st}</span></td></tr>`;
  }).join("");
  const map = (IA.station_map || []).map((m) => `<tr><td>${esc(m.areas)}</td><td>${esc(m.station)}</td></tr>`).join("");
  return `<h2 class="sec">수온 수집 상태 (실데이터)</h2>
    ${live ? `<table class="t"><thead><tr><th>관측소</th><th>코드</th><th>마지막 관측</th><th style="text-align:right">지난 시간</th><th>상태</th></tr></thead><tbody>${rows}</tbody></table>`
      : `<p class="src warn">${esc(dataLabel())}</p>`}
    <div class="src">1시간마다 받아요 · 2시간 넘으면 '조금 늦음', 24시간 넘으면 '갱신 늦음'</div>
    <h2 class="sec">어가 → 관할 관측소 (2026-12-19 확정, backend/water.py)</h2>
    <table class="t"><thead><tr><th>어가 주소에 이 말이 있으면</th><th>관할 관측소</th></tr></thead><tbody>${map}</tbody></table>
    <h2 class="sec">정할 것</h2>`;
}

function exportScreen(s) { // M-10 데이터 내보내기
  const ds = s.datasets.map((d) => {
    const days = d.days ? `<select class="exp-days" aria-label="기간">${d.days.map((n) => `<option value="${n}"${n === 30 || n === 7 && !d.days.includes(30) ? " selected" : ""}>최근 ${n}일</option>`).join("")}</select>` : "";
    const st = d.kind === "stations" ? "" : `<select class="exp-st" aria-label="관측소"><option value="all">관측소 전체</option>${stationRows().map((r) => `<option value="${esc(r.code)}">${esc(r.name)}</option>`).join("")}</select>`;
    return `<div class="card metric" data-kind="${esc(d.kind)}"><h3>${esc(d.label)}</h3>${badge(d.status)}<p class="tb" style="font-size:14px">${esc(d.desc)}</p>
      <div class="filters">${st}${days}</div><div class="exps">${expBtn({ kind: d.kind }, "CSV")}${expBtn({ kind: d.kind, format: "json" }, "JSON")}</div></div>`;
  }).join("");
  const planned = s.planned.map((p) => `<tr><td>${esc(p.label)}</td><td>${esc(p.from)}</td><td>${esc(p.unit)}</td><td>${expOff()}</td></tr>`).join("");
  const rulesHtml = s.rules.map((r) => `<div class="card metric rule"><h3>${esc(r.label)}</h3>${badge(r.status)}
    <p class="tb" style="font-size:14px">${esc(r.text)}</p>${need(r.need)}</div>`).join("");
  return head(s) + legend() + `<h2 class="sec">지금 내려받을 수 있는 것 (실데이터)</h2><div class="grid2">${ds}</div>
    <p class="src ${live ? "" : "warn"}">${esc(dataLabel())} · 출처: ${esc(live ? live.source : WATER.source)}</p>
    <h2 class="sec">${esc(s.planned_title)}</h2>
    <table class="t"><thead><tr><th>데이터</th><th>화면</th><th>묶는 단위</th><th></th></tr></thead><tbody>${planned}</tbody></table>
    <h2 class="sec">내보내기 규칙</h2><div class="grid2">${rulesHtml}</div>`;
}

function bindExport() { // 기간·관측소 고르면 버튼 조건을 바꿈
  document.querySelectorAll(".card[data-kind]").forEach((c) => {
    const sync = () => c.querySelectorAll("button.exp[data-exp]").forEach((b) => {
      const q = new URLSearchParams(b.dataset.exp);
      const st = c.querySelector(".exp-st"), d = c.querySelector(".exp-days");
      if (st) q.set("station_code", st.value);
      if (d) q.set("days", d.value);
      b.dataset.exp = q.toString();
    });
    c.querySelectorAll("select").forEach((x) => x.addEventListener("change", sync)); sync();
  });
}

// ---------- 수온 추이 (한 줄, 특보 기간은 바탕 띠, 25·28℃ 기준선) ----------
function exampleTrend() {
  const t = WATER.trend;
  const levelAt = (d) => { let lv = "없음"; for (const [x, l] of t.levels) if (x <= d) lv = l; return lv; };
  return { station: t.station, points: t.points.map(([d, v]) => ({ d, v, lv: levelAt(d) })) };
}

async function loadTrend(code) {
  if (code === "example") return exampleTrend();
  const h = await adminGet(`/api/admin/water/history?station_code=${encodeURIComponent(code)}&days=30`);
  return { station: h.station_name, points: h.days.map((x) => ({ d: x.date.slice(5), v: x.water_temp, lv: x.alert_level })) };
}

function drawTrend(t) {
  const el = $("#chart");
  const pts = t.points, n = pts.length;
  if (n < 2) { el.innerHTML = `<p class="src">날짜별 값이 아직 모자라요 (${n}일)</p>`; return; }
  const W = 880, H = 300, L = 44, R = 130, T = 16, B = 34;
  const vs = pts.map((p) => p.v);
  const y0 = Math.floor(Math.min(...vs)) - 1, y1 = Math.ceil(Math.max(...vs)) + 1;
  const x = (i) => L + (i * (W - L - R)) / (n - 1);
  const y = (v) => T + ((y1 - v) * (H - T - B)) / (y1 - y0);
  const step = (W - L - R) / (n - 1);
  let bands = "", start = 0;
  for (let i = 1; i <= n; i++) {
    if (i === n || pts[i].lv !== pts[start].lv) {
      const lv = pts[start].lv;
      if (["예비특보", "주의보", "경보"].includes(lv)) {
        const xa = start === 0 ? L : x(start) - step / 2, xb = i === n ? x(n - 1) : x(i - 1) + step / 2;
        bands += `<rect class="band-${lv}" x="${xa}" y="${T}" width="${xb - xa}" height="${H - T - B}"><title>${lv}</title></rect>`;
        if (lv === "경보") bands += `<text x="${(xa + xb) / 2}" y="${T + 14}" text-anchor="middle" style="fill:var(--color-danger-text);font-size:11px">경보</text>`;
      }
      start = i;
    }
  }
  const ticks = []; for (let v = y0; v <= y1; v++) ticks.push(v);
  const grid = ticks.map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/>`).join("");
  const yl = ticks.filter((v) => (v - y0) % 2 === 0).map((v) => `<text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v}℃</text>`).join("");
  const every = Math.max(1, Math.round(n / 6));
  const xl = pts.map((p, i) => (i % every === 0 || i === n - 1 ? `<text x="${x(i)}" y="${H - 12}" text-anchor="middle">${+p.d.slice(0, 2)}/${+p.d.slice(3)}</text>` : "")).join("");
  const inRange = WATER.trend.lines.filter((r) => r.at >= y0 && r.at <= y1);
  const refs = inRange.map((r) => `<g class="ref"><line x1="${L}" x2="${W - R}" y1="${y(r.at)}" y2="${y(r.at)}"/>
    <text x="${W - R + 6}" y="${y(r.at) + 4}">${esc(r.label)}</text></g>`).join("");
  const path = pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join("");
  const last = pts[n - 1];
  const hits = pts.map((p, i) => `<rect class="hit" data-i="${i}" x="${x(i) - step / 2}" y="${T}" width="${step}" height="${H - T - B}"/>`).join("");
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t.station)} 날짜별 하루 최고 수온">
    ${bands}<g class="grid">${grid}</g><g class="axis">${yl}${xl}</g>${refs}
    <path class="series" d="${path}"/>
    <circle class="dot" cx="${x(n - 1)}" cy="${y(last.v)}" r="4"/>
    <text x="${x(n - 1) + 8}" y="${y(last.v) - 8}" style="fill:var(--color-text);font-size:12px">${esc(t.station)} ${last.v.toFixed(1)}℃</text>
    <line class="cross" id="cross" y1="${T}" y2="${H - B}" visibility="hidden"/>
    <circle class="dot" id="hdot" r="4" visibility="hidden"/>${hits}</svg>
    <div class="src">${inRange.length < WATER.trend.lines.length ? esc(IA.refs_out) + " · " : ""}특보 단계 바탕색: 예비특보 · 주의보 · 경보 (경보 = 28℃ 3일 이상) — 앱이 하루 최고 수온으로 계산한 값이라 실제 발령과 다를 수 있어요 (확인 필요)</div>
    <details class="tv"><summary>표로 보기</summary><table class="t"><thead><tr><th>날짜</th><th style="text-align:right">하루 최고 수온</th><th>단계</th></tr></thead>
    <tbody>${pts.map((p) => `<tr><td>${esc(p.d)}</td><td class="num">${p.v.toFixed(1)}℃</td><td>${esc(p.lv)}</td></tr>`).join("")}</tbody></table></details>`;
  const tip = $("#tip"), cross = el.querySelector("#cross"), hdot = el.querySelector("#hdot");
  el.querySelectorAll(".hit").forEach((h) => {
    h.addEventListener("mousemove", (e) => {
      const i = +h.dataset.i, p = pts[i];
      cross.setAttribute("x1", x(i)); cross.setAttribute("x2", x(i)); cross.setAttribute("visibility", "visible");
      hdot.setAttribute("cx", x(i)); hdot.setAttribute("cy", y(p.v)); hdot.setAttribute("visibility", "visible");
      tip.innerHTML = `<b>${+p.d.slice(0, 2)}월 ${+p.d.slice(3)}일</b><br>하루 최고 ${p.v.toFixed(1)}℃<br>${esc(p.lv)}`;
      tip.hidden = false; tip.style.left = e.clientX + 14 + "px"; tip.style.top = e.clientY + 14 + "px";
    });
    h.addEventListener("mouseleave", () => { tip.hidden = true; cross.setAttribute("visibility", "hidden"); hdot.setAttribute("visibility", "hidden"); });
  });
}

async function showTrend() {
  const sel = $("#trendSel");
  $("#trendExp").innerHTML = sel.value === "example" ? "" : expBtn({ kind: "daily", station_code: sel.value, days: 30 }, "이 관측소 30일 CSV");
  try { drawTrend(await loadTrend(sel.value)); }
  catch (e) { $("#chart").innerHTML = `<p class="src warn">수온 추이를 불러오지 못했어요 (${esc(e.message)})</p>`; }
}

async function showCalendar() {
  const el = $("#cal");
  if (!live) { el.innerHTML = `<p class="src warn">${esc(dataLabel())}</p>`; return; }
  try {
    const series = await Promise.all(live.stations.map(async (x) => {
      const h = await adminGet(`/api/admin/water/history?station_code=${encodeURIComponent(x.station_code)}&days=30`);
      return { name: h.station_name, days: h.days };
    }));
    el.innerHTML = alertCalendar(series);
  } catch (e) { el.innerHTML = `<p class="src warn">달력을 불러오지 못했어요 (${esc(e.message)})</p>`; }
}

// ---------- 그리기 ----------
function render() {
  const id = location.hash.slice(1) || IA.screens[0].id;
  const s = IA.screens.find((x) => x.id === id) || IA.screens[0];
  nav(s.id);
  const v = $("#view");
  if (s.id === "overview") { v.innerHTML = overview(s); bindMap(); }
  else if (s.id === "water") {
    v.innerHTML = water(s);
    $("#trendSel").addEventListener("change", showTrend);
    showTrend();
    showCalendar();
  } else if (s.id === "export") { v.innerHTML = exportScreen(s); bindExport(); }
  else if (s.metrics) v.innerHTML = metrics(s);
  else v.innerHTML = rules(s);
  document.title = `${s.label} · ${IA.title}`;
}
window.addEventListener("hashchange", () => { render(); window.scrollTo(0, 0); });
pinBar();
await Promise.all([loadLive(), loadStats()]);
render();
