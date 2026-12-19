// '수온 상세 (일·주·월)' 화면 (S-26, /s-26) — 홈 '지역별 수온 확인'에서 연다. 피그마: 07 수온 (일·주·월) [IA 추가 12/19]
// 관련 기능: F-01 · 수온 기록 API가 아직 없어 그래프는 '시연용 예시' 값이다. 주의보 기준선 28.0°C
import * as ui from "../components/ui.js";

const LIMIT = 28.0;
// 시연용 예시 수열 (시안 곡선 모양을 따른다 · 실제 관측값 아님)
const SERIES = {
  day: { sub: ["sub_day", "서귀포 · 오늘 (4시간 간격)"], head: ["head_day", "오후에 기준을 넘었어요"], x: ["0시", "4시", "8시", "12시", "16시", "20시", "지금"], y: [25.9, 25.8, 26.2, 26.9, 27.6, 28.1, 28.0] },
  week: { sub: ["sub_week", "서귀포 · 지난 7일"], head: ["head_week", "주의보 기준을 넘었어요"], x: ["월", "화", "수", "목", "금", "토", "오늘"], y: [25.8, 26.1, 26.2, 26.7, 27.2, 28.1, 28.0] },
  month: { sub: ["sub_month", "서귀포 · 지난 30일"], head: ["head_month", "이번 달 처음 기준에 닿았어요"], x: ["11/20", "11/25", "11/30", "12/5", "12/10", "12/15", "오늘"], y: [25.6, 26.0, 25.8, 26.4, 26.2, 27.3, 28.0] },
};

// 시안(07 수온) 크기: 알약 세그먼트 46 · 카드 안 부제 12 + 제목 19/800 · 통계 카드 70 (라벨 11, 값 20/500)
const CSS = `
.s26 .fx-body { gap: 12px; }
.s26 .fx-chips.seg { border-radius: var(--radius-pill); padding: 4px; }
.s26 .fx-chips.seg .fx-chip { border-radius: var(--radius-pill); min-height: 38px; font-size: 14px; }
.s26 .s26-card { padding: 18px 16px 14px; gap: 0; border-radius: 22px; }
.s26 .s26-card .sub { font-size: 12px; color: var(--color-text-muted); }
.s26 .s26-card .fx-badge { font-size: 11px; min-height: 20px; padding: 0 8px; color: var(--color-text); }
.s26 .s26-card h1 { font-size: 19px; font-weight: 800; line-height: 1.35; margin: 2px 0 14px; }
.s26 .s26-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.s26 .s26-stat { border: 1px solid var(--color-border); border-radius: 18px; padding: 12px 12px 10px; display: flex; flex-direction: column; gap: 2px; min-height: 70px; }
.s26 .s26-stat span { font-size: 11px; }
.s26 .s26-stat b { font-size: 20px; font-weight: 500; letter-spacing: -0.3px; }
.s26 .s26-stat.on { background: var(--color-primary); border-color: var(--color-primary); color: var(--color-bg); }
.s26 .s26-acc { border: 1px solid var(--color-border); border-radius: 22px; padding: 0 24px; }
.s26 .s26-acc > button { width: 100%; display: flex; justify-content: space-between; align-items: center; min-height: 60px; border: 0; background: none; font: inherit; color: var(--color-text); cursor: pointer; padding: 0; }
.s26 .s26-acc > button b { font-size: 14px; font-weight: 800; }
.s26 .s26-acc > button span { font-size: 12px; font-weight: 700; }
.s26 .s26-acc .fx-kv { font-size: 14px; padding: 10px 0; }
.s26 .s26-src { font-size: 11.5px; color: var(--color-text-muted); padding: 0 4px; }
.s26 .fx-chart .grid { stroke: var(--color-text); stroke-width: .8; }
.s26 .fx-chart .th { stroke: var(--alert-adv-fg); stroke-width: 1.2; stroke-dasharray: 4 3; }
.s26 .fx-chart .line { stroke-width: 2.2; }
.s26 .fx-chart text { font-size: 11px; }
`;
if (!document.getElementById("css-s-26")) document.head.insertAdjacentHTML("beforeend", `<style id="css-s-26">${CSS}</style>`);

export default async function render(el, screen, { t }) {
  let mode = ui.params().mode || "day";
  let open = false;

  function draw() {
    const s = SERIES[mode];
    const title = { day: t("title_day", "일간 수온"), week: t("title_week", "주간 수온"), month: t("title_month", "월간 수온") }[mode];
    const body = ui.page(el, { top: ui.topBar({ title }), tab: "home", cls: "s26" });
    const max = Math.max(...s.y), min = Math.min(...s.y), avg = s.y.reduce((a, b) => a + b, 0) / s.y.length;
    body.innerHTML = `
      ${ui.chips("mode", [{ value: "day", label: t("seg_day", "일") }, { value: "week", label: t("seg_week", "주") }, { value: "month", label: t("seg_month", "월") }], mode).replace('class="fx-chips"', 'class="fx-chips seg"')}
      ${ui.card(`<div style="display:flex;justify-content:space-between;align-items:center"><span class="sub">${ui.esc(t(s.sub[0], s.sub[1]))}</span>${ui.badge(t("demo", "시연용 예시"), "grey")}</div>
        <h1>${ui.esc(t(s.head[0], s.head[1]))}</h1>${chart(s, t)}`, "s26-card")}
      <div class="s26-stats">${stat(t("max", "최고"), max, true)}${stat(t("avg", "평균"), avg)}${stat(t("min", "최저"), min)}</div>
      <section class="s26-acc"><button id="acc" aria-expanded="${open}"><b>${ui.esc(t("by_date", "날짜별 수온"))}</b><span>${ui.esc(open ? t("collapse", "접기") : t("expand", "펼치기"))}</span></button>
        ${open ? `<div style="padding-bottom:8px">${s.x.map((x, i) => `<div class="fx-kv"><span>${ui.esc(x)}</span><span class="num">${s.y[i].toFixed(1)}°C ${s.y[i] >= LIMIT ? ui.badge(t("over", "기준 넘음"), "warn") : ""}</span></div>`).join("")}</div>` : ""}</section>
      <p class="s26-src">${ui.esc(t("source", "출처: [수온 데이터 출처] · 매일 06:30 관측 기준"))}</p>`;
    ui.bind(el);
    ui.onChips(body, "mode", (v) => { mode = v; draw(); });
    body.querySelector("#acc").onclick = () => { open = !open; draw(); };
  }
  draw();
}

function stat(label, v, strong = false) {
  return `<div class="s26-stat ${strong ? "on" : ""}"><span>${ui.esc(label)}</span><b class="num">${v.toFixed(1)}°C</b></div>`;
}

// 시안 그래프: 진한 가로선 3줄, 주의보 기준 빨간 점선 + 오른쪽 끝 '28.0°C' 알약, 아래로 옅어지는 면
function chart(s, t) {
  const W = 326, H = 186, L = 18, R = 20, T = 14, B = 34, G = 50; // G: 가로선 간격
  const hi = LIMIT + 0.8, lo = Math.min(...s.y) - 0.3;
  const k = Math.min(38, (H - B - T - 6) / (hi - lo));
  const X = (i) => L + (i * (W - L - R)) / (s.y.length - 1);
  const Y = (v) => T + (hi - v) * k;
  const pts = s.y.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(" ");
  const last = s.y.length - 1, base = H - B + 2;
  const grid = [0, 1, 2].map((n) => `<line class="grid" x1="0" x2="${W}" y1="${T + n * G}" y2="${T + n * G}"/>`).join("");
  const ty = Y(LIMIT);
  return `<svg class="fx-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${ui.esc(s.x.map((x, i) => `${x} ${s.y[i]}도`).join(", "))}">
    <defs><linearGradient id="s26g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--color-primary);stop-opacity:.28"/><stop offset="1" style="stop-color:var(--color-primary);stop-opacity:0"/></linearGradient></defs>
    ${grid}
    <polygon points="${X(0)},${base} ${pts} ${X(last)},${base}" style="fill:url(#s26g)"/>
    <line class="th" x1="0" x2="${W}" y1="${ty}" y2="${ty}"/>
    <polyline class="line" points="${pts}"/>
    ${s.y.map((v, i) => `<circle class="pt" cx="${X(i)}" cy="${Y(v)}" r="${i === last ? 5 : 3.6}" style="${i === last ? "stroke-width:0" : "fill:var(--color-bg);stroke:var(--color-primary);stroke-width:1.8"}"/>`).join("")}
    <rect x="${W - 56}" y="${T - 9}" width="56" height="20" rx="10" style="fill:var(--color-primary)"/><text x="${W - 28}" y="${T + 5}" text-anchor="middle" style="fill:var(--color-bg);font-weight:700">${LIMIT.toFixed(1)}°C</text>
    <text x="${W - 4}" y="${T + 23}" text-anchor="end" style="fill:var(--alert-adv-fg);font-size:10px">${ui.esc(t("limit", "주의보 기준"))}</text>
    ${s.x.map((x, i) => `<text x="${X(i)}" y="${H - 8}" text-anchor="middle" style="${i === last ? "font-weight:700;fill:var(--color-text)" : ""}">${ui.esc(x)}</text>`).join("")}
  </svg>`;
}
