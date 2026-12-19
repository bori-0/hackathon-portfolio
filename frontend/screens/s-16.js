// '검색' 화면 (S-16, /s-16) — 입력하는 동안 연관 검색어, 글자가 맞는 화면 먼저, 문장이면 화면 제안. 피그마: 06 · S-16 검색
// 관련 기능: F-09 · 화면 제안은 이 파일 안의 낱말 맞추기다 (AI 호출 없음 · '제안'으로 표시)
import * as ui from "../components/ui.js";
import { SCREENS } from "../screens.js";

// 연관 검색어 (시안 예시) — 누르면 그 화면으로 간다
const SUGGEST = [
  { q: "폐사 신고 기한", to: "/s-09" },
  { q: "폐사 기록 남기기", to: "/s-06" },
  { q: "폐사 신고 서류", to: "/s-09" },
  { q: "오늘 할 일", to: "/s-02" },
  { q: "출하 계산", to: "/s-03" },
  { q: "수온 그래프", to: "/s-26" },
  { q: "수조 정보", to: "/s-14" },
  { q: "자주 묻는 질문", to: "/s-17" },
];
// 화면 결과에 먼저 보여 줄 화면 (시안의 짧은 제목·설명). 나머지는 screens.js 목록에서 찾는다
const ENTRIES = [
  { id: "s-09", to: "/s-09", title: ["r_s09", "신고 안내 · 특약 없음"], sub: ["r_s09_sub", "시·군·구에 10일 안에 신고 · 예상 복구비"], kw: "폐사 신고 기한 서류 죽" },
  { id: "s-10", to: "/s-10", title: ["r_s10", "신고 안내 · 특약 있음"], sub: ["r_s10_sub", "수협 준비 자료 · 보험금(선택)"], kw: "폐사 신고 보험 특약 수협" },
  { id: "s-08", to: "/s-08", title: ["r_s08", "폐사 기록"], sub: ["r_s08_sub", "내 정보 › 기록"], kw: "기록 일지 폐사 죽" },
  { id: "s-02", to: "/s-02", title: ["r_s02", "오늘 할 일"], sub: ["r_s02_sub", "특보 단계별 할 일 체크"], kw: "할 일 사료 산소 체크" },
  { id: "s-03", to: "/s-03", title: ["r_s03", "출하 판단"], sub: ["r_s03_sub", "지금 출하할까, 더 키울까"], kw: "출하 가격 손익 키울" },
  { id: "s-26", to: "/s-26", title: ["r_s26", "수온 상세"], sub: ["r_s26_sub", "일간 · 주간 · 월간 수온"], kw: "수온 온도 그래프" },
  { id: "s-14", to: "/s-14", title: ["r_s14", "수조 정보"], sub: ["r_s14_sub", "양식동 · 수조별 마릿수"], kw: "수조 양식동 마릿수" },
  { id: "s-17", to: "/s-17", title: ["r_s17", "자주 묻는 질문"], sub: ["r_s17_sub", "할 일과 기준의 근거"], kw: "질문 근거 왜" },
];
// 시안(06 · S-16) 크기: 입력 48 · 연관 검색어 행 47 · 결과 행 66 · 구획 제목 12
const CSS = `
.s16 .fx-body { gap: 0; }
.s16 .s16-box { display: flex; align-items: center; gap: 8px; height: 50px; padding: 0 8px 0 14px; border: 1.5px solid var(--color-primary); border-radius: 14px; background: var(--color-bg); }
.s16 .s16-box input { flex: 1; min-width: 0; border: 0; outline: none; background: none; font: inherit; font-size: 15px; font-weight: 600; color: var(--color-text); height: 100%; padding: 0; }
.s16 .s16-box input::-webkit-search-cancel-button { display: none; }
.s16 .s16-x { width: 32px; height: 32px; border: 0; background: none; display: flex; align-items: center; justify-content: center; cursor: pointer; padding: 0; }
.s16 .s16-x span { width: 16px; height: 16px; border-radius: 50%; background: var(--color-border); color: var(--color-text); display: flex; align-items: center; justify-content: center; }
.s16 .s16-cap { font-size: 12px; font-weight: 600; color: var(--color-text-muted); margin: 20px 4px 8px; }
.s16 .s16-list { border: 1px solid var(--color-border); border-radius: 18px; padding: 4px 18px; background: var(--color-bg); }
.s16 .s16-sug { width: 100%; display: flex; align-items: center; gap: 12px; min-height: 47px; border: 0; background: none; font: inherit; font-size: 15px; font-weight: 500; color: var(--color-text); text-align: left; cursor: pointer; padding: 0 2px; }
.s16 .s16-sug + .s16-sug, .s16 .s16-res + .s16-res { border-top: 1px solid var(--color-border); }
.s16 .s16-res { width: 100%; display: flex; align-items: center; gap: 8px; min-height: 66px; border: 0; background: none; font: inherit; color: var(--color-text); text-align: left; cursor: pointer; padding: 0; }
.s16 .s16-res .t { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.s16 .s16-res b { font-size: 15px; font-weight: 800; }
.s16 .s16-res small { font-size: 12px; color: var(--color-text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.s16 .s16-ai { margin-top: 14px; border-radius: 18px; padding: 16px 18px; background: var(--alert-pre-bg); display: flex; flex-direction: column; gap: 6px; }
.s16 .s16-ai .fx-badge { align-self: flex-start; background: var(--color-bg); font-size: 11px; min-height: 20px; padding: 0 7px; }
.s16 .s16-ai q { font-size: 13px; color: var(--color-text-muted); margin-top: 4px; }
.s16 .s16-ai b { font-size: 16px; font-weight: 800; }
.s16 .s16-ai .fx-btn { min-height: 44px; border-radius: 14px; font-size: 15px; margin-top: 6px; }
.s16 .s16-note { font-size: 12px; color: var(--color-text-muted); margin: 12px 4px 0; }
`;
if (!document.getElementById("css-s-16")) document.head.insertAdjacentHTML("beforeend", `<style id="css-s-16">${CSS}</style>`);
// 화면별 찾는 낱말 (문장 제안용)
const WORDS = {
  "s-09": ["신고", "죽", "폐사", "기한", "어디", "특약 없"], "s-10": ["보험", "특약", "수협"], "s-06": ["기록", "죽었", "마리"],
  "s-02": ["할 일", "사료", "산소", "체크"], "s-03": ["출하", "팔", "가격", "키울"], "s-26": ["수온", "온도", "그래프"],
  "s-14": ["수조", "양식동", "마릿수"], "s-17": ["질문", "왜", "근거"], "s-08": ["기록", "일지"],
};

export default async function render(el, screen, { t }) {
  let q = "";
  const body = ui.page(el, { top: ui.topBar({ title: t("title", "검색") }), tab: "home", cls: "s16" });
  body.innerHTML = `<label class="s16-box">${ui.icon("search", { size: 20 })}
      <input id="q" type="search" autocomplete="off" placeholder="${ui.esc(t("ph", "기능이나 화면을 찾아보세요"))}" aria-label="${ui.esc(t("title", "검색"))}">
      <button type="button" class="s16-x" id="clear" aria-label="${ui.esc(t("clear", "지우기"))}"><span>${ui.icon("close", { size: 10 })}</span></button></label>
    <div id="out"></div>`;
  const out = body.querySelector("#out");
  const input = body.querySelector("#q");
  input.oninput = () => { q = input.value.trim(); draw(); };
  body.querySelector("#clear").onclick = () => { input.value = ""; q = ""; draw(); input.focus(); };
  input.onkeydown = (e) => { if (e.key === "Enter") { const first = out.querySelector("[data-go]"); if (first) first.click(); } };
  const screens = SCREENS.filter((s) => !s.id.startsWith("a-"));
  // 결과 후보: 시안의 짧은 목록 먼저, 그다음 나머지 화면
  const pool = [
    ...ENTRIES.map((e) => ({ title: t(e.title[0], e.title[1]), sub: t(e.sub[0], e.sub[1]), to: e.to, kw: e.kw })),
    ...screens.filter((s) => !ENTRIES.some((e) => e.id === s.id) && s.id !== "s-16").map((s) => ({ title: s.name, sub: s.desc, to: s.route, kw: s.desc })),
  ];
  const sugRow = (s) => `<button class="s16-sug" data-go="${ui.esc(s.to)}">${ui.icon("search", { size: 20 })}<span>${ui.esc(s.q)}</span></button>`;
  const resRow = (r) => `<button class="s16-res" data-go="${ui.esc(r.to)}"><span class="t"><b>${ui.esc(r.title)}</b><small>${ui.esc(r.sub)}</small></span>${ui.icon("chevR", { size: 20 })}</button>`;

  function draw() {
    if (!q) {
      out.innerHTML = `<p class="s16-cap">${ui.esc(t("recent", "이런 걸 찾을 수 있어요"))}</p>
        <div class="s16-list">${SUGGEST.slice(0, 5).map(sugRow).join("")}</div>`;
      ui.bind(out); return;
    }
    const low = q.toLowerCase();
    const sug = SUGGEST.filter((s) => s.q.includes(q) || q.split(/\s+/).some((w) => w.length > 1 && s.q.includes(w))).slice(0, 3);
    // 점수: 검색어 전체가 제목에 있으면 4, 낱말마다 제목 2 · 설명·낱말 1 (같으면 시안 목록 순서)
    const words = q.split(/\s+/).filter((w) => w.length > 1);
    const score = (r) => (r.title.includes(q) ? 4 : 0) + (r.kw.toLowerCase().includes(low) ? 1 : 0) + words.reduce((n, w) => n + (r.title.includes(w) ? 2 : r.kw.includes(w) ? 1 : 0), 0);
    const hits = pool.map((r, i) => ({ r, i, n: score(r) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n || a.i - b.i).slice(0, 3).map((x) => x.r);
    const sentence = (/\s/.test(q) && q.length >= 8) || /[?？]$/.test(q);
    let ai = "";
    if (sentence) {
      const score = Object.entries(WORDS).map(([id, ws]) => [id, ws.filter((w) => q.includes(w)).length]).sort((a, b) => b[1] - a[1])[0];
      const pick = score && score[1] > 0 ? screens.find((s) => s.id === score[0]) : null;
      if (pick) ai = `<section class="s16-ai"><span class="fx-badge">${ui.esc(t("ai_badge", "AI 제안"))}</span>
        <q>${ui.esc(q)}</q><b>${ui.esc(t("ai_q", "이 화면이 맞나요?"))} ${ui.esc(pick.name)}</b>
        ${ui.btn(t("open", "열기"), { attrs: `data-go="${pick.route}"` })}</section>`;
    }
    out.innerHTML = `
      ${sug.length ? `<p class="s16-cap">${ui.esc(t("related", "연관 검색어"))}</p><div class="s16-list">${sug.map(sugRow).join("")}</div>` : ""}
      <p class="s16-cap">${ui.esc(t("results", "화면 결과 · 글자가 맞는 것 먼저"))}</p>
      ${hits.length ? `<div class="s16-list">${hits.map(resRow).join("")}</div>` : `<p class="fx-empty">${ui.esc(t("empty", "글자가 맞는 화면이 없어요"))}</p>`}
      ${ai}
      <p class="s16-note">${ui.esc(t("ai_note", "문장으로 물었을 때만 AI 제안이 떠요 · 최대 3초"))}</p>`;
    ui.bind(out);
  }
  draw();
  input.focus();
}
