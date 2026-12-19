// 관리자 화면 도식 (SVG). 색은 tokens.css 변수만, 축은 하나만, 빈 값은 '모름'.
// 데이터가 아직 없는 도식은 '모양 견본' — 빗금 막대, 숫자 없음 (값을 지어내지 않기)
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// 모양 견본 높이 (값 아님, 모양만 보이려는 고정 무늬)
const SHAPE = [0.42, 0.55, 0.5, 0.68, 0.86, 0.74, 0.6, 0.46, 0.38, 0.52, 0.64, 0.57];
const shape = (i, k = 0) => SHAPE[(i + k * 3) % SHAPE.length];
const REGIONS = ["제주", "서귀포", "성산포", "모슬포", "추자도"];
const WEEKS = ["1주", "2주", "3주", "4주", "5주", "6주", "7주", "8주"];
const MONTHS = ["1월", "2월", "3월", "4월", "5월", "6월", "7월", "8월", "9월", "10월", "11월", "12월"];

const DEFS = `<defs>
  <pattern id="ghost" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <rect width="6" height="6" class="g-bg"/><line x1="0" y1="0" x2="0" y2="6" class="g-ln"/></pattern>
  <pattern id="hide" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(135)">
    <rect width="5" height="5" class="h-bg"/><line x1="0" y1="0" x2="0" y2="5" class="h-ln"/></pattern>
  <pattern id="late" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <rect width="5" height="5" class="l-bg"/><line x1="0" y1="0" x2="0" y2="5" class="l-ln"/></pattern></defs>`;

const svg = (w, h, body, label) => `<svg class="vz" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">${DEFS}${body}</svg>`;
const ghostTag = `<span class="ghost-tag">모양 견본 · 값 아님</span>`;
const wrap = (inner, { ghost = true, note = "" } = {}) =>
  `<div class="vz-box">${ghost ? ghostTag : ""}${inner}${note ? `<div class="vz-note">${esc(note)}</div>` : ""}</div>`;

// ---- 세로 막대 (주별·월별·구간별). opts: band [i0,i1] 특보 기간, late k 최근 덜 모임, refs, nLabels, emphasis
function bars(cats, o = {}) {
  const W = o.w || 340, H = o.h || 200, L = 30, R = 8, T = 18, B = 30, n = cats.length;
  const bw = (W - L - R) / n, gap = Math.min(8, bw * 0.25);
  let body = `<g class="ax"><line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" class="base"/></g>`;
  if (o.band) body = `<rect class="band" x="${L + o.band[0] * bw}" y="${T}" width="${(o.band[1] - o.band[0] + 1) * bw}" height="${H - T - B}"/>
    <text class="band-t" x="${L + o.band[0] * bw + 4}" y="${T + 12}">특보 기간</text>` + body;
  cats.forEach((c, i) => {
    const h = (H - T - B) * (o.heights ? o.heights[i] : shape(i, o.seed || 0));
    const x = L + i * bw + gap / 2, y = H - B - h, late = o.late && i >= n - o.late;
    if (o.stack) { // 두 칸 쌓기: 강조(아래) + 나머지(회색)
      const h1 = h * (0.35 + 0.3 * shape(i, 2));
      body += `<rect class="mk-rest" x="${x}" y="${y}" width="${bw - gap}" height="${h - h1 - 2}" rx="3"/>
        <rect class="mk-emph" x="${x}" y="${H - B - h1}" width="${bw - gap}" height="${h1}" rx="3"/>`;
    } else body += `<rect class="${late ? "mk-late" : "mk"}" x="${x}" y="${y}" width="${bw - gap}" height="${h}" rx="4"/>`;
    if (o.n) body += `<text class="nl" x="${x + (bw - gap) / 2}" y="${y - 4}" text-anchor="middle">n=—</text>`;
    if (i % (o.every || 1) === 0) body += `<text class="xl" x="${x + (bw - gap) / 2}" y="${H - 10}" text-anchor="middle">${esc(c)}</text>`;
  });
  (o.refs || []).forEach((r) => {
    const x = L + r.at * bw;
    body += `<line class="ref" x1="${x}" x2="${x}" y1="${T}" y2="${H - B}"/><text class="ref-t" x="${x + 3}" y="${T + 10}">${esc(r.label)}</text>`;
  });
  body += `<text class="yl" x="${L - 6}" y="${T + 8}" text-anchor="end">${esc(o.y || "")}</text>`;
  const legend = o.stack ? `<div class="vz-legend"><i class="sw-emph"></i>${esc(o.stack[0])}<i class="sw-rest"></i>${esc(o.stack[1])}</div>` : "";
  const lateNote = o.late && !o.quiet ? `<div class="vz-legend"><i class="sw-late"></i>최근 ${o.late}칸: 아직 덜 모임 (기록이 늦게 들어옴)</div>` : "";
  return svg(W, H, body, o.label || "막대") + legend + lateNote;
}

// ---- 권역별 작은 막대 묶음 (같은 세로축)
function multiples(o = {}) {
  return `<div class="vz-multi">${REGIONS.map((r, k) => `<div><div class="vz-mt">${r}</div>${bars(WEEKS, { ...o, seed: k, every: 2, label: r, quiet: true, w: 220, h: 170 })}</div>`).join("")}</div>
    <div class="vz-legend"><i class="sw-late"></i>최근 ${o.late}주: 아직 덜 모임 (기록이 늦게 들어옴) · 노란 띠 = 특보 기간 · 다섯 칸 모두 같은 세로축</div>`;
}

// ---- 가로 막대 (많은 순)
function hbars(cats, o = {}) {
  const W = 340, rowH = 28, L = 90, R = 34, H = cats.length * rowH + 10;
  let body = "";
  const hs = cats.map((_, i) => 0.92 - i * (0.7 / Math.max(1, cats.length - 1)));
  cats.forEach((c, i) => {
    const y = 6 + i * rowH, w = (W - L - R) * (o.heights ? o.heights[i] : hs[i]);
    body += `<text class="cl" x="${L - 8}" y="${y + 15}" text-anchor="end">${esc(c)}</text>
      <rect class="${o.real ? "mk-real" : "mk"}" x="${L}" y="${y + 3}" width="${Math.max(w, 2)}" height="${rowH - 10}" rx="4"/>
      <text class="nl" x="${L + w + 6}" y="${y + 15}">${o.values ? esc(o.values[i]) : "—"}</text>`;
  });
  return svg(W, H, body, o.label || "가로 막대");
}

// ---- 칸 그림 (권역 × 주). hidden: 숨김 칸 [r,c]
function heat(o = {}) {
  const cols = o.cols || WEEKS, rows = o.rows || REGIONS;
  const W = 520, L = 60, T = 8, cw = (W - L - 6) / cols.length, ch = 30, H = T + rows.length * ch + 24;
  let body = "";
  rows.forEach((r, i) => {
    body += `<text class="cl" x="${L - 8}" y="${T + i * ch + 17}" text-anchor="end">${esc(r)}</text>`;
    cols.forEach((c, j) => {
      const hidden = (o.hidden || []).some(([a, b]) => a === i && b === j);
      const lv = Math.min(4, Math.floor(shape(i + j, i) * 5));
      body += `<rect x="${L + j * cw + 1}" y="${T + i * ch + 1}" width="${cw - 2}" height="${ch - 2}" rx="3" class="${hidden ? "cell-hide" : "cell g" + lv}"/>`;
    });
  });
  cols.forEach((c, j) => (body += `<text class="xl" x="${L + j * cw + cw / 2}" y="${H - 6}" text-anchor="middle">${esc(c)}</text>`));
  return svg(W, H, body, o.label || "칸 그림") +
    `<div class="vz-legend"><span>적음</span><i class="sw g0"></i><i class="sw g2"></i><i class="sw g4"></i><span>많음</span><i class="sw-hide"></i>3곳 미만 숨김</div>`;
}

// ---- 0 기준 위아래 (차이·들어옴/나감)
function diverging(cats, o = {}) {
  const W = 340, H = 200, L = 26, R = 8, T = 16, B = 28, n = cats.length, mid = T + (H - T - B) / 2;
  const bw = (W - L - R) / n;
  let body = `<line class="zero" x1="${L}" x2="${W - R}" y1="${mid}" y2="${mid}"/><text class="yl" x="${L - 6}" y="${mid + 4}" text-anchor="end">0</text>`;
  if (o.line) {
    const pts = cats.map((_, i) => [L + i * bw + bw / 2, mid - (shape(i, 1) - 0.55) * (H - T - B) * 0.9]);
    body += `<path class="ln-ghost" d="${pts.map((p, i) => (i ? "L" : "M") + p[0] + "," + p[1]).join("")}"/>`;
  } else cats.forEach((c, i) => {
    const up = (mid - T) * shape(i, 0) * 0.9, dn = (H - B - mid) * shape(i, 2) * 0.8, x = L + i * bw + 3;
    body += `<rect class="mk-emph" x="${x}" y="${mid - up}" width="${bw - 6}" height="${up}" rx="3"/>
      <rect class="mk-rest" x="${x}" y="${mid + 1}" width="${bw - 6}" height="${dn}" rx="3"/>`;
  });
  cats.forEach((c, i) => (i % (o.every || 1) === 0) && (body += `<text class="xl" x="${L + i * bw + bw / 2}" y="${H - 8}" text-anchor="middle">${esc(c)}</text>`));
  if (o.up) body += `<text class="ref-t" x="${L + 4}" y="${T + 10}">${esc(o.up)}</text><text class="ref-t" x="${L + 4}" y="${H - B - 4}">${esc(o.down)}</text>`;
  const legend = o.line ? "" : `<div class="vz-legend"><i class="sw-emph"></i>${esc(o.upKey)}<i class="sw-rest"></i>${esc(o.downKey)}</div>`;
  return svg(W, H, body, o.label || "위아래 막대") + legend;
}

// ---- 단계별 막대 (피해 발생 → 신고)
function steps(names) {
  const W = 340, rowH = 36, L = 118, H = names.length * rowH + 8;
  let body = "";
  names.forEach((nm, i) => {
    const w = (W - L - 44) * (1 - i * 0.22);
    body += `<text class="cl" x="${L - 8}" y="${6 + i * rowH + 19}" text-anchor="end">${esc(nm)}</text>
      <rect class="mk" x="${L}" y="${6 + i * rowH + 4}" width="${w}" height="${rowH - 12}" rx="4"/>
      <text class="nl" x="${L + w + 6}" y="${6 + i * rowH + 19}">— 곳</text>`;
  });
  return svg(W, H, body, "신고 단계");
}

// ---- 비율 막대 목록 (채움률·동의율)
function meters(items, o = {}) {
  return `<div class="meters">${items.map((it) => `<div class="mt-row"><span class="mt-name">${esc(it)}</span>
    <span class="mt-track"><span class="mt-fill ${o.real ? "real" : ""}" style="width:${o.real ? 0 : 30 + 50 * shape(it.length, 1)}%"></span></span>
    <span class="mt-v">${o.real ? "" : "—%"}</span></div>`).join("")}</div>`;
}

// ---- 숫자 칸 + 작은 추이
function statSpark(label) {
  const pts = WEEKS.map((_, i) => `${10 + i * 22},${40 - shape(i, 4) * 30}`).join(" ");
  return `<div class="stat"><div class="stat-l">${esc(label)}</div><div class="stat-v">— 건</div>
    <svg viewBox="0 0 180 44" class="spark"><defs></defs><polyline points="${pts}" class="ln-ghost"/></svg></div>`;
}

// ---- 표 (빈 줄)
function emptyTable(cols, rows = 3) {
  return `<table class="t vz-t"><thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead>
    <tbody>${Array.from({ length: rows }, () => `<tr>${cols.map(() => `<td class="muted">—</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}

// ia.json의 viz 지시 → 도식
export function renderViz(v) {
  if (!v) return "";
  const note = v.note || "";
  switch (v.type) {
    case "multiples": return wrap(multiples({ band: [3, 5], late: 1, y: v.y }), { note });
    case "stack": return wrap(bars(WEEKS, { stack: v.keys, band: [3, 5], y: v.y }), { note });
    case "bars": return wrap(bars(v.cats || WEEKS, { y: v.y, n: v.n, refs: v.refs, late: v.late }), { note });
    case "months": return wrap(bars(MONTHS, { y: v.y, every: 2 }), { note });
    case "hbars": return wrap(hbars(v.cats, {}), { note });
    case "heat": return wrap(heat({ hidden: [[4, 1], [4, 2], [2, 6]] }), { note });
    case "diverging": return wrap(diverging(v.months ? MONTHS : WEEKS, { up: v.up, down: v.down, upKey: v.upKey, downKey: v.downKey, every: v.months ? 2 : 1 }), { note });
    case "diffline": return wrap(diverging(WEEKS, { line: true, up: v.up, down: v.down }), { note });
    case "steps": return wrap(steps(v.steps), { note });
    case "meters": return wrap(meters(v.items), { note });
    case "stat": return wrap(statSpark(v.label), { note });
    case "table": return wrap(emptyTable(v.cols), { note });
    case "groups": return wrap(bars(v.cats, { y: v.y, n: true }), { note });
    default: return "";
  }
}

// ================= 값이 있는 도식 (관리자 통계 API) =================
// 시연용 가상 데이터는 늘 '시연용 가상 데이터' 표시를 붙인다 (실제 통계와 헷갈리지 않게)
const fmt = (n) => (n == null ? "—" : Number(n).toLocaleString("ko-KR"));
const short = (n) => (Math.abs(n) >= 10000 ? `${+(n / 10000).toFixed(1)}만` : fmt(n)); // 축 글자 (좁은 칸)
const tagFor = (S) => (S.data === "demo" ? `<span class="ghost-tag demo-tag">시연용 가상 데이터</span>` : "");
const box = (S, inner, note = "") => `<div class="vz-box">${tagFor(S)}${inner}${note ? `<div class="vz-note">${esc(note)}</div>` : ""}</div>`;
const nice = (m) => { if (m <= 0) return 1; const p = 10 ** Math.floor(Math.log10(m)); return Math.ceil(m / p / (m / p > 5 ? 2 : 1)) * p * (m / p > 5 ? 2 : 1); };

// 세로 막대 (값·n 표시, 특보 주 띠, 1칸 = 1값)
function vbars(cats, vals, o = {}) {
  const W = o.w || 340, H = o.h || 200, L = 40, R = 8, T = 20, B = 30, n = cats.length;
  const top = o.max ?? nice(Math.max(1, ...vals.filter((v) => v != null)));
  const bw = (W - L - R) / n, gap = Math.min(8, bw * 0.25), y = (v) => H - B - ((H - T - B) * v) / top;
  let body = "";
  (o.bandIdx || []).forEach((i) => (body += `<rect class="band" x="${L + i * bw}" y="${T}" width="${bw}" height="${H - T - B}"/>`));
  if (o.bandIdx?.length) body += `<text class="band-t" x="${L + o.bandIdx[0] * bw + 3}" y="${T - 6}">특보</text>`;
  body += `<line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" class="base"/>
    <text class="yl" x="${L - 6}" y="${T + 4}" text-anchor="end">${short(top)}</text><text class="yl" x="${L - 6}" y="${H - B}" text-anchor="end">0</text>`;
  cats.forEach((c, i) => {
    const v = vals[i], x = L + i * bw + gap / 2;
    if (v != null) {
      const h = Math.max(v > 0 ? 2 : 0, H - B - y(v));
      body += `<rect class="mk-real" x="${x}" y="${H - B - h}" width="${bw - gap}" height="${h}" rx="3"><title>${esc(c)}: ${fmt(v)}${o.unit ? " " + esc(o.unit) : ""}${o.n ? ` (n=${fmt(o.n[i])})` : ""}</title></rect>`;
      if (o.labels) body += `<text class="nl" x="${x + (bw - gap) / 2}" y="${H - B - h - 4}" text-anchor="middle">${fmt(v)}</text>`;
    } else body += `<text class="nl" x="${x + (bw - gap) / 2}" y="${H - B - 4}" text-anchor="middle">—</text>`;
    if (o.n) body += `<text class="nn" x="${x + (bw - gap) / 2}" y="${H - 1}" text-anchor="middle">${o.nPrefix ?? "n="}${short(o.n[i])}</text>`;
    if (i % (o.every || 1) === 0) body += `<text class="xl" x="${x + (bw - gap) / 2}" y="${H - (o.n ? 13 : 10)}" text-anchor="middle">${esc(c)}</text>`;
  });
  if (o.y) body += `<text class="yl" x="${L}" y="${T - 8}">${esc(o.y)}</text>`;
  return svg(W, H, body, o.label || "막대");
}

const DATA = {
  mort_weekly(S) {
    const M = S.mort_weekly, weeks = S.period.weeks;
    const top = nice(Math.max(1, ...M.regions.flatMap((r) => r.values || [])));
    const cells = M.regions.map((r) => `<div><div class="vz-mt">${esc(r.name)} <span class="muted">${r.farms}곳</span></div>${r.hidden
      ? `<div class="vz-hidden">동의 어가 ${S.farms.small_group}곳 미만이라 숨김</div>`
      : vbars(weeks, r.values, { max: top, every: 3, w: 220, h: 170, bandIdx: r.alert_weeks, unit: M.unit, label: r.name })}</div>`).join("");
    return box(S, `<div class="vz-multi">${cells}</div>`, `주 = 월요일 시작 (${weeks[0]}~) · 노란 띠 = 그 권역에 주의보·경보(28℃)가 있던 주 (실측 수온으로 앱 계산) · 다섯 칸 모두 같은 세로축 (${M.unit})`);
  },
  report_steps(S) {
    const st = S.report_steps, max = Math.max(1, ...st.map((s) => s.value || 0));
    const W = 340, rowH = 36, L = 118, H = st.length * rowH + 8;
    let body = "";
    st.forEach((s, i) => {
      const w = s.value == null ? 0 : ((W - L - 60) * s.value) / max;
      body += `<text class="cl" x="${L - 8}" y="${6 + i * rowH + 19}" text-anchor="end">${esc(s.label)}</text>` + (s.value == null
        ? `<rect class="mk" x="${L}" y="${6 + i * rowH + 4}" width="${W - L - 60}" height="${rowH - 12}" rx="4"/><text class="nl" x="${L + 6}" y="${6 + i * rowH + 19}">${esc(s.note)}</text>`
        : `<rect class="mk-real" x="${L}" y="${6 + i * rowH + 4}" width="${Math.max(w, 2)}" height="${rowH - 12}" rx="4"/><text class="nl" x="${L + w + 6}" y="${6 + i * rowH + 19}">${fmt(s.value)}곳</text>`);
    });
    return box(S, svg(W, H, body, "신고 단계"), "어가 수 (이름 없이) · 시·군·구 신고는 칸이 없어 빗금");
  },
  sea_tank_diff(S) {
    const v = S.sea_tank_diff.values, weeks = S.period.weeks, W = 340, H = 200, L = 34, R = 8, T = 16, B = 28, n = v.length;
    const m = Math.max(0.5, ...v.filter((x) => x != null).map(Math.abs)), lim = Math.ceil(m * 2) / 2, mid = T + (H - T - B) / 2;
    const x = (i) => L + ((W - L - R) * (i + 0.5)) / n, y = (d) => mid - ((H - T - B) / 2) * (d / lim);
    const pts = v.map((d, i) => (d == null ? null : [x(i), y(d), d]));
    let body = `<line class="zero" x1="${L}" x2="${W - R}" y1="${mid}" y2="${mid}"/><text class="yl" x="${L - 6}" y="${mid + 4}" text-anchor="end">0</text>
      <text class="yl" x="${L - 6}" y="${T + 4}" text-anchor="end">+${lim}</text><text class="yl" x="${L - 6}" y="${H - B}" text-anchor="end">−${lim}</text>
      <path class="ln-real" d="${pts.filter(Boolean).map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + "," + p[1].toFixed(1)).join("")}"/>`;
    pts.forEach((p, i) => p && (body += `<circle class="dot-real" cx="${p[0]}" cy="${p[1]}" r="4"><title>${esc(weeks[i])}주: ${p[2] > 0 ? "+" : ""}${p[2]}℃</title></circle>`));
    weeks.forEach((w, i) => i % 3 === 0 && (body += `<text class="xl" x="${x(i)}" y="${H - 8}" text-anchor="middle">${esc(w)}</text>`));
    body += `<text class="ref-t" x="${L + 4}" y="${T + 10}">수조가 더 따뜻</text><text class="ref-t" x="${L + 4}" y="${H - B - 4}">수조가 더 시원</text>`;
    return box(S, svg(W, H, body, "수조 − 바다 수온"), "주 평균 (수조 = 사육관리일지, 바다 = 관할 관측소 하루 최고)");
  },
  temp_mort_rate(S, v) {
    const d = S.temp_mort_rate;
    return box(S, vbars(d.cats, d.values, { n: d.n, labels: true, y: d.unit, unit: d.unit, h: 220 }),
      "가로 = 수조 수온(℃) · 아래 숫자 n = 어가·일 수 · 수온은 사육관리일지 · 보유는 수조 정보 마릿수");
  },
  care_groups(S) {
    const d = S.care_groups;
    return box(S, vbars(d.cats, d.values, { n: d.n, labels: true, y: d.unit, unit: d.unit, h: 210 }),
      "특보 날 할 일 체크 비율로 어가를 나눔 · n = 어가 수 · 원인이라고 단정하지 않음 (함께 나타나는 경향)");
  },
  symptom_heat(S) { return heatData(S, S.symptom_heat.rows, S.period.weeks, S.symptom_heat.values, S.symptom_heat.unit, "증상이 적힌 폐사 마릿수 ÷ 권역의 동의 어가 수 (어가가 많은 권역이 늘 진하게 보이지 않게) · 증상 종류별 건수는 오른쪽"); },
  mort_heat(S) {
    const R = S.mort_weekly.regions;
    return heatData(S, R.map((r) => `${r.name} (${r.farms}곳)`), S.period.weeks, R.map((r) => r.values && r.values.map((x) => Math.round(x / r.farms))), "어가당 폐사 마릿수", `동의 어가가 ${S.farms.small_group}곳 미만인 권역은 줄 전체를 숨김 (합계로 거꾸로 계산되지 않게 한 칸 더 숨기는 규칙은 확정 전)`);
  },
  symptom_kinds(S) {
    const d = S.symptom_kinds, max = Math.max(1, ...d.values);
    return box(S, hbars(d.cats, { heights: d.values.map((x) => x / max * 0.95), values: d.values.map(fmt), real: true, label: "증상 종류" }), d.note);
  },
  flow_monthly(S) {
    const m = S.flow_monthly.months, cats = MONTHS, W = 340, H = 210, L = 44, R = 8, T = 16, B = 28, n = 12;
    const top = nice(Math.max(1, ...m.map((x) => Math.max(x.in, x.out)))), mid = T + (H - T - B) / 2, bw = (W - L - R) / n, k = (H - T - B) / 2 / top;
    let body = `<line class="zero" x1="${L}" x2="${W - R}" y1="${mid}" y2="${mid}"/>
      <text class="yl" x="${L - 6}" y="${T + 4}" text-anchor="end">+${short(top)}</text><text class="yl" x="${L - 6}" y="${H - B}" text-anchor="end">−${short(top)}</text>`;
    m.forEach((x, i) => {
      const X = L + i * bw + 3;
      body += `<rect class="mk-real" x="${X}" y="${mid - x.in * k}" width="${bw - 6}" height="${x.in * k}" rx="3"><title>${i + 1}월 입식 ${fmt(x.in)}마리</title></rect>
        <rect class="mk-out" x="${X}" y="${mid + 1}" width="${bw - 6}" height="${x.out * k}" rx="3"><title>${i + 1}월 출하 ${fmt(x.ship)} + 폐사 ${fmt(x.dead)}마리</title></rect>`;
      if (i % 2 === 0) body += `<text class="xl" x="${X + (bw - 6) / 2}" y="${H - 8}" text-anchor="middle">${cats[i]}</text>`;
    });
    return box(S, svg(W, H, body, "월별 들어온 것·나간 것") + `<div class="vz-legend"><i class="sw-real"></i>들어옴 (입식)<i class="sw-out"></i>나감 (출하 + 폐사)</div>`, "마리 · 칸에 마우스를 올리면 출하·폐사를 나눠 보여 줌");
  },
  stock_monthly(S) {
    const d = S.stock_monthly;
    return box(S, vbars(MONTHS, d.values, { every: 2, y: "마리", unit: "마리" }), d.note);
  },
  completeness(S) { return box(S, metersData(S.completeness.map((c) => ({ label: c.label, pct: c.pct, sub: `${fmt(c.n)}건` }))), "괄호 안 칸이 채워진 기록의 비율 · 양식별 필수 칸 목록은 확정 전"); },
  consent(S) {
    const c = S.consent, all = Object.values(c).reduce((a, b) => a + b, 0) || 1;
    return box(S, metersData(Object.entries(c).map(([k, v]) => ({ label: k, pct: Math.round((100 * v) / all), sub: `${v}곳` }))), `전체 ${all}곳 중 '동의'만 통계에 셈 · 지금 셈: ${S.farms.counted}곳`);
  },
};

function heatData(S, rows, cols, values, unit, note) {
  const W = 560, L = 96, T = 8, cw = (W - L - 6) / cols.length, ch = 30, H = T + rows.length * ch + 24;
  const all = values.flat().filter((x) => x != null), max = Math.max(1, ...all);
  let body = "";
  rows.forEach((r, i) => {
    body += `<text class="cl" x="${L - 8}" y="${T + i * ch + 19}" text-anchor="end">${esc(r)}</text>`;
    cols.forEach((c, j) => {
      const v = values[i] ? values[i][j] : null;
      const lv = v == null ? null : v === 0 ? 0 : Math.min(4, 1 + Math.floor((v / max) * 3.999));
      body += `<rect x="${L + j * cw + 1}" y="${T + i * ch + 1}" width="${cw - 2}" height="${ch - 2}" rx="3" class="${lv == null ? "cell-hide" : "cell g" + lv}"><title>${esc(r)} ${esc(c)}주: ${v == null ? "숨김 (3곳 미만)" : fmt(v) + " " + unit}</title></rect>`;
    });
  });
  cols.forEach((c, j) => j % 2 === 0 && (body += `<text class="xl" x="${L + j * cw + cw / 2}" y="${H - 6}" text-anchor="middle">${esc(c)}</text>`));
  return box(S, svg(W, H, body, unit) + `<div class="vz-legend"><span>0</span><i class="sw g0"></i><i class="sw g2"></i><i class="sw g4"></i><span>많음 (${fmt(max)} ${esc(unit)})</span><i class="sw-hide"></i>3곳 미만 숨김</div>`, note);
}

function metersData(items) {
  return `<div class="meters">${items.map((it) => `<div class="mt-row"><span class="mt-name">${esc(it.label)}</span>
    <span class="mt-track"><span class="mt-fill real" style="width:${it.pct ?? 0}%"></span></span>
    <span class="mt-v">${it.pct == null ? "—" : it.pct + "%"}<small> ${esc(it.sub || "")}</small></span></div>`).join("")}</div>`;
}

// ia.json의 viz.stat 키 → 값이 있는 도식. 키가 없거나 통계가 없으면 null (모양 견본을 그대로 씀)
export function renderData(v, S) {
  if (!v?.stat || !S || !DATA[v.stat]) return null;
  try { return DATA[v.stat](S, v); } catch { return null; }
}

// ---- 실데이터: 달력 칸 그림 (관측소 × 날짜, 칸 = 특보 단계)
export function alertCalendar(series) { // series: [{name, days:[{date, water_temp, alert_level}]}]
  const dates = [...new Set(series.flatMap((s) => s.days.map((d) => d.date)))].sort();
  if (!dates.length) return `<p class="src">날짜별 값이 아직 없어요</p>`;
  const W = 880, L = 64, T = 6, cw = Math.min(40, (W - L - 10) / dates.length), ch = 30, H = T + series.length * ch + 26;
  let body = "";
  series.forEach((s, i) => {
    const by = Object.fromEntries(s.days.map((d) => [d.date, d]));
    body += `<text class="cl" x="${L - 8}" y="${T + i * ch + 20}" text-anchor="end">${esc(s.name)}</text>`;
    dates.forEach((d, j) => {
      const v = by[d];
      const cls = v ? "lvc-" + v.alert_level : "lvc-none";
      body += `<rect class="cal ${cls}" x="${L + j * cw + 1}" y="${T + i * ch + 1}" width="${cw - 2}" height="${ch - 2}" rx="4">
        <title>${esc(s.name)} ${d} · ${v ? v.water_temp.toFixed(1) + "℃ · " + v.alert_level : "모름"}</title></rect>`;
      if (v && v.alert_level !== "없음") body += `<text class="cal-t" x="${L + j * cw + cw / 2}" y="${T + i * ch + 19}" text-anchor="middle">${esc(v.alert_level[0])}</text>`;
    });
  });
  const every = Math.max(1, Math.round(dates.length / 8));
  dates.forEach((d, j) => (j % every === 0 || j === dates.length - 1) && (body += `<text class="xl" x="${L + j * cw + cw / 2}" y="${H - 6}" text-anchor="middle">${+d.slice(5, 7)}/${+d.slice(8)}</text>`));
  const CW = Math.max(L + dates.length * cw + 10, 300);
  return svg(CW, H, body, "관측소별 날짜별 특보 단계").replace('class="vz"', `class="vz" style="max-width:${CW}px"`) +
    `<div class="vz-legend"><i class="sw lvc-없음"></i>없음<i class="sw lvc-예비특보"></i>예비특보 (예)<i class="sw lvc-주의보"></i>주의보 (주)<i class="sw lvc-경보"></i>경보 (경)<i class="sw lvc-none"></i>모름 (값 없음)</div>`;
}

export { esc };
