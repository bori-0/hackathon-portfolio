// 관리자 화면 IA 초안 (기관·운영진 전용). 문구·구조는 ia.json, 이 파일은 그리기만
// 수온은 관리자 API(/api/admin/water, X-Admin-Pin)에서. 연결 안 되면 ia.json 스냅샷
import { API_BASE } from "../api.js";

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

async function loadLive() {
  try { live = await adminGet("/api/admin/water"); liveErr = ""; }
  catch (e) { live = null; liveErr = e.message; }
  // PIN을 켠 서버에서만 PIN 칸을 보여 줌 (시안 단계는 PIN 없이 열림)
  const box = $(".adm-pin"); if (box) box.hidden = !/PIN/.test(liveErr);
}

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


// ---------- 제주 지도 (관측소 핀) ----------
// 위치는 관측소 위경도로 계산 (가로 1° ≈ 93km, 세로 1° ≈ 111km 비율 그대로). 추자도는 멀어서 왼쪽 위 작은 상자로
const POS = { DT_0004: [33.5275, 126.54305], DT_0010: [33.24, 126.56166], DT_0022: [33.47472, 126.92777], DT_0023: [33.21444, 126.25111], DT_0021: [33.96194, 126.30027] };
const COAST = [[126.16,33.32],[126.17,33.28],[126.24,33.22],[126.30,33.20],[126.40,33.225],[126.48,33.23],[126.56,33.235],[126.65,33.255],
  [126.74,33.28],[126.83,33.32],[126.90,33.38],[126.94,33.45],[126.90,33.50],[126.84,33.53],[126.76,33.555],[126.66,33.545],[126.58,33.52],
  [126.50,33.515],[126.42,33.49],[126.33,33.455],[126.25,33.42],[126.19,33.37]];
const LON0 = 125.97, LAT1 = 33.68;
const px = ([lat, lon]) => [(lon - LON0) * 800, (LAT1 - lat) * 955];

function smooth(pts) { // 닫힌 Catmull-Rom → 부드러운 해안선
  const n = pts.length; let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d + "Z";
}

function jejuMap() {
  const W = 880, H = 520;
  const rows = stationRows();
  const island = smooth(COAST.map(([lon, lat]) => px([lat, lon])));
  const pin = (r) => {
    let [x, y] = r.code === "DT_0021" ? [120, 92] : px(POS[r.code]);
    const label = `${r.name} ${r.temp == null ? "—" : r.temp.toFixed(1) + "℃"}`;
    const w = label.length * 13 + 26, up = r.code === "DT_0010" || r.code === "DT_0023" ? 1 : -1; // 남쪽 핀은 글상자를 아래로
    const bx = Math.min(Math.max(x - w / 2, 6), W - w - 6), by = up > 0 ? y + 8 : y - 74;
    return `<g class="pin" data-code="${esc(r.code)}" tabindex="0">
      <path class="pin-mark" d="M${x},${y} c-7,-10 -11,-15 -11,-21 a11,11 0 1 1 22,0 c0,6 -4,11 -11,21z"/>
      <circle class="pin-hole" cx="${x}" cy="${y - 21}" r="4"/>
      <rect class="pin-box" x="${bx}" y="${by}" width="${w}" height="34" rx="10"/>
      <text class="pin-name" x="${bx + 12}" y="${by + 22}">${esc(r.name)} <tspan class="pin-temp">${r.temp == null ? "—" : r.temp.toFixed(1) + "℃"}</tspan></text>
      <rect class="pin-lv lv-${esc(r.level)}" x="${bx + w - 10}" y="${by + 6}" width="4" height="22" rx="2"/>
    </g>`;
  };
  const chuja = `<rect class="inset" x="30" y="10" width="180" height="110" rx="12"/><text class="inset-t" x="44" y="112">${esc(IA.map.chuja)}</text>`;
  const when = live ? (live.checked_at || "").replace("T", " ").slice(0, 16) + " 관측" : esc(IA.pin.fallback);
  return `<div class="card map-card">
    <div class="map-head"><b>🌡 ${esc(IA.map.title)}</b><span>${when}</span></div>
    <svg class="jeju" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(IA.map.title)} — 관측소 5곳">
      <path class="sea-ring" d="${island}"/><path class="land" d="${island}"/>
      <ellipse class="halla" cx="${px([33.362, 126.533])[0]}" cy="${px([33.362, 126.533])[1]}" rx="60" ry="30"/>
      ${chuja}${rows.map(pin).join("")}
    </svg>
    <div class="map-foot"><span class="src">${esc(IA.map.note)} · 핀 옆 세로 막대 색 = 특보 단계 (없음·예비특보·주의보·경보), 표는 아래</span>
      <a href="#water">${esc(IA.map.more)}</a></div></div>`;
}

function bindMap() {
  const tip = $("#tip"); const by = Object.fromEntries(stationRows().map((r) => [r.code, r]));
  document.querySelectorAll(".pin").forEach((g) => {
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
  if (k.live === "max_temp") {
    const t = rows.filter((r) => r.temp != null).sort((a, b) => b.temp - a.temp)[0];
    return t ? `${t.temp.toFixed(1)}℃` : null;
  }
  return k.value;
}

function overview(s) {
  const kpis = s.kpis.map((k) => {
    const v = kpiValue(k);
    const note = k.live === "max_temp" && v ? stationRows().filter((r) => r.temp != null).sort((a, b) => b.temp - a.temp)[0].name : k.note;
    return `<div class="card kpi"><div class="lb">${esc(k.label)}</div>
      <div class="v ${v == null ? "empty" : ""}">${v == null ? "연결 전" : esc(v)}</div>${badge(k.status)}<div class="nt">${esc(note)}</div></div>`;
  }).join("");
  const blocks = s.blocks.map((b) => `<div class="card metric"><h3>${esc(b.title)}</h3><div class="form">${esc(b.form)}</div>
    ${b.link ? `<p><a href="#${b.link}">자세히 보기 →</a></p>` : `<div class="wire">${esc(b.form)}</div>${badge(b.status)}`}</div>`).join("");
  return head(s) + legend() + `<div class="kpis">${kpis}</div>` + jejuMap() + `<div class="grid2" style="margin-top:12px">${blocks}</div>` + stationTable();
}

function stationTable() {
  const rows = stationRows().map((st) => `<tr><td>${esc(st.name)} <span class="muted">(${esc(st.where)})</span></td><td>${esc(st.code)}</td>
    <td class="num">${st.temp == null ? "—" : st.temp.toFixed(1) + "℃"}</td>
    <td><span class="lv lv-${esc(st.level)}">${esc(st.level)}</span>${st.since ? ` <span class="muted">${esc(st.since)}부터</span>` : ""}</td>
    <td class="num">${st.farms == null ? "—" : st.farms}</td></tr>`).join("");
  return `<h2 class="sec">관측소 수온</h2>
    <p class="src ${live ? "" : "warn"}">${esc(dataLabel())}</p>
    <table class="t"><thead><tr><th>관측소</th><th>코드</th><th style="text-align:right">수온</th><th>특보 단계</th><th style="text-align:right">관할 어가</th></tr></thead>
    <tbody>${rows}</tbody></table>
    <div class="src">출처: ${esc(live ? live.source : WATER.source)}</div>`;
}

function water(s) {
  const opts = (live ? live.stations.map((x) => `<option value="${esc(x.station_code)}">${esc(x.station_name)} — ${esc(IA.trend_live_label)}</option>`).join("") : "")
    + `<option value="example">${esc(IA.trend_example_label)}</option>`;
  return head(s) + stationTable() + `<h2 class="sec">${esc(s.trend.title)}</h2>
    <div class="filters"><select id="trendSel" aria-label="관측소">${opts}</select></div>
    <div class="card chart" id="chart"></div>`;
}

function metrics(s) {
  const cards = s.metrics.map((m) => `<div class="card metric"><h3>${esc(m.label)}</h3>${badge(m.status)}
    <div class="wire">${esc(m.form)}</div><div class="tb">${esc(m.tables)}</div>${need(m.need)}</div>`).join("");
  return head(s) + legend() + `<div class="grid2">${cards}</div>`;
}

function rules(s) {
  const cards = s.rules.map((r) => `<div class="card metric rule"><h3>${esc(r.label)}</h3>${badge(r.status)}
    <p class="tb" style="font-size:14px">${esc(r.text)}</p>${need(r.need)}</div>`).join("");
  return head(s) + legend() + `<div class="grid2">${cards}</div>` +
    `<p class="src">${esc(IA.needs_title)} — <a href="${esc(IA.doc_link)}" target="_blank" rel="noopener">${esc(IA.doc_label)}</a></p>`;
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
  try { drawTrend(await loadTrend(sel.value)); }
  catch (e) { $("#chart").innerHTML = `<p class="src warn">수온 추이를 불러오지 못했어요 (${esc(e.message)})</p>`; }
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
  } else if (s.metrics) v.innerHTML = metrics(s);
  else v.innerHTML = rules(s);
  document.title = `${s.label} · ${IA.title}`;
}
window.addEventListener("hashchange", () => { render(); window.scrollTo(0, 0); });
pinBar();
await loadLive();
render();
