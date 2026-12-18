// 관리자 화면 IA 초안 (기관·운영진 전용). 문구·구조는 ia.json, 이 파일은 그리기만
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const IA = await (await fetch("ia.json")).json();
const ICON = { ok: "✓", calc: "△", missing: "✕" };
const badge = (st) => `<span class="badge ${st}">${ICON[st]} ${esc(IA.status_labels[st])}</span>`;

$("#title").textContent = IA.title;
$("#audience").textContent = IA.audience;
$("#draft").textContent = IA.draft;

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

function overview(s) {
  const kpis = s.kpis.map((k) => `<div class="card kpi"><div class="lb">${esc(k.label)}</div>
    <div class="v ${k.value == null ? "empty" : ""}">${k.value == null ? "연결 전" : esc(k.value)}</div>
    ${badge(k.status)}<div class="nt">${esc(k.note)}</div></div>`).join("");
  const blocks = s.blocks.map((b) => `<div class="card metric"><h3>${esc(b.title)}</h3><div class="form">${esc(b.form)}</div>
    ${b.link ? `<p><a href="#${b.link}">자세히 보기 →</a></p>` : `<div class="wire">${esc(b.form)}</div>${badge(b.status)}`}</div>`).join("");
  return head(s) + legend() + `<div class="kpis">${kpis}</div><div class="grid2">${blocks}</div>` + stationTable(IA.screens.find((x) => x.id === "water"));
}

function stationTable(w) {
  const rows = w.stations.map((st) => `<tr><td>${esc(st.name)} <span class="muted">(${esc(st.where)})</span></td><td>${esc(st.code)}</td>
    <td class="num">${st.temp.toFixed(1)}℃</td><td><span class="lv lv-${esc(st.level)}">${esc(st.level)}</span></td></tr>`).join("");
  return `<h2 class="sec">관측소 수온 · ${esc(w.checked_at)}</h2>
    <table class="t"><thead><tr><th>관측소</th><th>코드</th><th style="text-align:right">수온</th><th>특보 단계</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="src">출처: ${esc(w.source)}</div>`;
}

function water(s) {
  return head(s) + stationTable(s) + `<h2 class="sec">${esc(s.trend.title)}</h2><div class="card chart" id="chart"></div>`;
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

// ---- 수온 추이 (한 줄, 특보 기간은 바탕 띠 + 이름, 25·28℃ 기준선)
function drawTrend(t) {
  const W = 880, H = 300, L = 44, R = 130, T = 16, B = 34;
  const pts = t.points, n = pts.length;
  const y0 = 24, y1 = 30;
  const x = (i) => L + (i * (W - L - R)) / (n - 1);
  const y = (v) => T + ((y1 - v) * (H - T - B)) / (y1 - y0);
  const levelAt = (i) => { let lv = "없음"; for (const [d, l] of t.levels) if (d <= pts[i][0]) lv = l; return lv; };
  // 띠: 같은 단계가 이어진 구간
  let bands = "", start = 0;
  for (let i = 1; i <= n; i++) {
    if (i === n || levelAt(i) !== levelAt(start)) {
      const lv = levelAt(start);
      if (lv !== "없음") {
        const xa = start === 0 ? L : (x(start - 1) + x(start)) / 2, xb = i === n ? x(n - 1) : (x(i - 1) + x(i)) / 2;
        bands += `<rect class="band-${lv}" x="${xa}" y="${T}" width="${xb - xa}" height="${H - T - B}"><title>${lv}</title></rect>`;
        if (lv === "경보") bands += `<text x="${(xa + xb) / 2}" y="${T + 14}" text-anchor="middle" class="axis" style="fill:var(--color-danger-text);font-size:11px">경보</text>`;
      }
      start = i;
    }
  }
  const grid = [24, 25, 26, 27, 28, 29, 30].map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/>`).join("");
  const yl = [24, 26, 28, 30].map((v) => `<text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v}℃</text>`).join("");
  const xl = pts.map((p, i) => (i % 5 === 0 || i === n - 1 ? `<text x="${x(i)}" y="${H - 12}" text-anchor="middle">${p[0].slice(3)}일</text>` : "")).join("");
  const refs = t.lines.map((r) => `<g class="ref"><line x1="${L}" x2="${W - R}" y1="${y(r.at)}" y2="${y(r.at)}"/>
    <text x="${W - R + 6}" y="${y(r.at) + 4}">${esc(r.label)}</text></g>`).join("");
  const path = pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[1]).toFixed(1)}`).join("");
  const last = pts[n - 1];
  const hits = pts.map((p, i) => `<rect class="hit" data-i="${i}" x="${x(i) - (W - L - R) / (n - 1) / 2}" y="${T}" width="${(W - L - R) / (n - 1)}" height="${H - T - B}"/>`).join("");
  const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t.title)}">
    ${bands}<g class="grid">${grid}</g><g class="axis">${yl}${xl}</g>${refs}
    <path class="series" d="${path}"/>
    <circle class="dot" cx="${x(n - 1)}" cy="${y(last[1])}" r="4"/>
    <text class="axis" x="${x(n - 1) + 8}" y="${y(last[1]) - 8}" style="fill:var(--color-text);font-size:12px">${esc(t.station)} ${last[1]}℃</text>
    <line class="cross" id="cross" y1="${T}" y2="${H - B}" visibility="hidden"/>
    <circle class="dot" id="hdot" r="4" visibility="hidden"/>${hits}</svg>`;
  const rows = pts.map((p, i) => `<tr><td>${p[0]}</td><td class="num">${p[1].toFixed(1)}℃</td><td>${levelAt(i)}</td></tr>`).join("");
  const el = $("#chart");
  el.innerHTML = svg + `<div class="src">특보 단계 바탕색: 예비특보 · 주의보 · 경보 (경보 = 28℃ 3일 이상, 띠에 마우스를 올리면 이름) — 단계는 앱이 하루 최고 수온으로 계산한 값이에요. 실제 발령과 다를 수 있어요 (확인 필요)</div>
    <details class="tv"><summary>표로 보기</summary><table class="t"><thead><tr><th>날짜</th><th style="text-align:right">하루 최고 수온</th><th>단계</th></tr></thead><tbody>${rows}</tbody></table></details>`;
  const tip = $("#tip"), cross = el.querySelector("#cross"), hdot = el.querySelector("#hdot");
  el.querySelectorAll(".hit").forEach((h) => {
    h.addEventListener("mousemove", (e) => {
      const i = +h.dataset.i, p = pts[i];
      cross.setAttribute("x1", x(i)); cross.setAttribute("x2", x(i)); cross.setAttribute("visibility", "visible");
      hdot.setAttribute("cx", x(i)); hdot.setAttribute("cy", y(p[1])); hdot.setAttribute("visibility", "visible");
      tip.innerHTML = `<b>8월 ${+p[0].slice(3)}일</b><br>하루 최고 ${p[1].toFixed(1)}℃<br>${levelAt(i)}`;
      tip.hidden = false; tip.style.left = e.clientX + 14 + "px"; tip.style.top = e.clientY + 14 + "px";
    });
    h.addEventListener("mouseleave", () => { tip.hidden = true; cross.setAttribute("visibility", "hidden"); hdot.setAttribute("visibility", "hidden"); });
  });
}

function render() {
  const id = location.hash.slice(1) || IA.screens[0].id;
  const s = IA.screens.find((x) => x.id === id) || IA.screens[0];
  nav(s.id);
  const v = $("#view");
  if (s.id === "overview") v.innerHTML = overview(s);
  else if (s.id === "water") { v.innerHTML = water(s); drawTrend(s.trend); }
  else if (s.metrics) v.innerHTML = metrics(s);
  else v.innerHTML = rules(s);
  document.title = `${s.label} · ${IA.title}`;
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", render);
render();
