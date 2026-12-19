// 공통 화면 부품 (design/components/*.json · design/fishcare_design.md v2 기준)
// 화면 파일(screens/<id>.js)이 import 해서 쓴다. 색은 tokens.css 변수만, 글은 화면의 t("키","기본값")로 넘긴다.
// 이 파일이 만드는 것: 상단 바 · 하단 탭 바 · 버튼 · 입력창 · 칩 · 체크박스 · 토글 · 카드 · 목록 행 · 확인 창 · 스낵바 · 스티키 배너 · 아이콘
// 앱 상태(로그인·게스트·어장·수조·기록)는 시연용으로 브라우저 localStorage에 둔다 (API가 생기면 그쪽으로 옮긴다).

const CSS_ID = "ui-css";
if (!document.getElementById(CSS_ID)) {
  const link = document.createElement("link");
  link.id = CSS_ID; link.rel = "stylesheet"; link.href = "components/ui.css";
  document.head.append(link);
}

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const fmt = (n) => (n == null || n === "" || Number.isNaN(Number(n)) ? "" : Number(n).toLocaleString("ko-KR"));
// 시연 날짜: 주소 끝에 ?demo=2026-08-01 을 붙이면 그 날짜를 '오늘'로 쓴다 (지난여름 특보 재현, 기획서 0절·8절). ?demo=off 로 끈다
export const demoDate = () => {
  try {
    const q = new URLSearchParams(location.search).get("demo");
    if (q === "off") localStorage.removeItem("demoDate");
    else if (/^\d{4}-\d{2}-\d{2}$/.test(q || "")) localStorage.setItem("demoDate", q);
    return localStorage.getItem("demoDate");
  } catch { return null; }
};
export const today = () => demoDate() || new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);

/* ------------------------------------------------------------------ 아이콘 (선 1.9px, 24 viewBox) */
const P = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  chevR: '<path d="M9 6l6 6-6 6"/>',
  chevD: '<path d="M6 9l6 6 6-6"/>',
  chevU: '<path d="M6 15l6-6 6 6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  tank: '<ellipse cx="12" cy="7" rx="7" ry="2.6" class="fill-tint"/><path d="M5 7v9c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6V7"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>',
  home: '<path d="M4 11l8-6.5 8 6.5v8.5H4z" class="fill-tint"/><path d="M10 19.5v-5h4v5"/>',
  mic: '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M6 11.5a6 6 0 0 0 12 0M12 17.5v3"/>',
  user: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c1.2-3.8 4-5.5 7.5-5.5s6.3 1.7 7.5 5.5"/>',
  thermo: '<path d="M14 14.8V4a2 2 0 0 0-4 0v10.8a4 4 0 1 0 4 0z"/>',
  nav: '<path d="M3 11l18-8-8 18-2-8z"/>',
  scale: '<path d="M12 4v16M6 20h12M5 7h14"/><path d="M5 7l-2.5 6h5zM19 7l-2.5 6h5z"/>',
  doc: '<path d="M7 3.5h7l4 4V20.5H7z"/><path d="M14 3.5v4h4M9.5 12h6M9.5 15.5h6"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r=".8"/><circle cx="4" cy="12" r=".8"/><circle cx="4" cy="18" r=".8"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/>',
  alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17h.01"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M10.3 3.5h3.4l.5 2.4 1.9 1.1 2.3-.8 1.7 2.9-1.8 1.6v2.2l1.8 1.6-1.7 2.9-2.3-.8-1.9 1.1-.5 2.4h-3.4l-.5-2.4-1.9-1.1-2.3.8-1.7-2.9 1.8-1.6v-2.2L3.9 9.1l1.7-2.9 2.3.8 1.9-1.1z"/>',
  camera: '<path d="M4 8h3.5l1.5-2.5h6L16.5 8H20v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  phone: '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>',
  help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.8 9.5a2.3 2.3 0 0 1 4.4.9c0 1.6-2.2 2-2.2 3.4M12 17h.01"/>',
  edit: '<path d="M5 19h4L19 9l-4-4L5 15z"/>',
  trash: '<path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13"/>',
  send: '<path d="M4 12l16-8-6 16-2.5-6.5z"/>',
  download: '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>',
  fish: '<path d="M3 12c3-4.5 8-6 12-4.5 2 .8 3.5 2.4 4.5 4.5-1 2.1-2.5 3.7-4.5 4.5C11 18 6 16.5 3 12z"/><circle cx="15" cy="11" r=".9"/><path d="M3 12l-1.5-2.5M3 12l-1.5 2.5"/>',
  wave: '<path d="M3 9c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0M3 15c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0"/>',
  logout: '<path d="M14 4.5H5v15h9M10 12h10M16.5 8.5L20 12l-3.5 3.5"/>',
  calendar: '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  keyboard: '<rect x="3" y="6.5" width="18" height="11" rx="2"/><path d="M7 10.5h.01M11 10.5h.01M15 10.5h.01M8 14h8"/>',
  refresh: '<path d="M19 12a7 7 0 1 1-2-4.9M19 4.5V8h-3.5"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
};
export function icon(name, { size = 22, cls = "" } = {}) {
  return `<svg class="ico ${cls}" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${P[name] || ""}</svg>`;
}

/* ------------------------------------------------------------------ 앱 상태 (시연용 · localStorage) */
const KEY = "gh.state.v1";
const DEFAULT = {
  user: null,            // { id, name, phone, address, via } · 게스트면 { guest: true }
  onboarded: false,      // 처음 설정(S-11)을 마쳤는지
  notifAsked: false,
  insurance: "모름",      // 가입 · 미가입 · 모름 (모름은 미가입으로 계산)
  deductible: 20,        // 자기부담금 % (모르면 20)
  region: "서귀포",       // 특보 해역 (관측소)
  farms: [
    { id: 1, name: "제주수산", addr: "서귀포시 대정읍", tanks: 6 },
    { id: 2, name: "한림수산", addr: "제주시 한림읍", tanks: 4 },
    { id: 3, name: "성산수산", addr: "서귀포시 성산읍", tanks: 8 },
  ],
  farmId: 1,
  buildings: [ // 양식동 (S-14) — 칸: { no, empty, stocked, count, weight, thermo }
    { id: 1, name: "1양식동", rows: 2, cols: 4, cells: {} },
  ],
  records: [],           // { id, date, kind, building, tank, count, symptom, temp, tempSource, oxygen, photos, content, edited }
  reports: { town: false, city: false, endDate: "", insurance: 0 },
  submissions: [],       // 접수 내역 (S-21)
  notif: { alert: true, todo: true, report: true, night: false },
  heroStyle: "number",   // number · bar · gauge
  diagnosisSeen: [],
};
export function getState() {
  try { return { ...structuredClone(DEFAULT), ...JSON.parse(localStorage.getItem(KEY) || "{}") }; }
  catch { return structuredClone(DEFAULT); }
}
export function setState(patch) {
  const s = { ...getState(), ...(typeof patch === "function" ? patch(getState()) : patch) };
  localStorage.setItem(KEY, JSON.stringify(s));
  return s;
}
export const isGuest = () => !!getState().user?.guest;
export const isLoggedIn = () => !!getState().user && !getState().user.guest;
// 시연용 로그인: 회원가입·문자 인증 없이 대표 계정(가상 어가 '제주수산', farm 1)으로 들어가요.
// 시작 화면(A-03)·회원가입(A-04)의 [시연용으로 건너뛰기], 또는 주소에 ?login=demo 를 붙이면 돼요. 로그아웃(설정 S-27)으로 풀려요
export function demoLogin() {
  setState({ user: { id: "demo", name: "시연 계정", phone: "", address: "서귀포시 대정읍", via: "demo" }, onboarded: true, notifAsked: true, farmId: 1 });
}
try { if (new URLSearchParams(location.search).get("login") === "demo" && !isLoggedIn()) demoLogin(); } catch { /* 주소 읽기 실패는 무시 */ }
// 글자 크기(설정 S-27): 앱 어디서 열어도 저장된 값으로 맞춘다
document.documentElement.style.zoom = { 크게: "1.12", "아주 크게": "1.25" }[getState().fontScale] || "1";
export const currentFarm = () => { const s = getState(); return s.farms.find((f) => f.id === s.farmId) || s.farms[0]; };

/* ------------------------------------------------------------------ 이동 (해시 주소 + 넘길 값) */
export function go(route, params) {
  if (params !== undefined) sessionStorage.setItem("gh.params", JSON.stringify(params));
  else sessionStorage.removeItem("gh.params");
  const h = "#" + route;
  if (location.hash === h || (route === "/" && (location.hash === "" || location.hash === "#/"))) window.dispatchEvent(new HashChangeEvent("hashchange"));
  else location.hash = h;
}
export function params() { try { return JSON.parse(sessionStorage.getItem("gh.params") || "null") || {}; } catch { return {}; } }
export const back = () => (history.length > 1 ? history.back() : go("/"));

/* ------------------------------------------------------------------ 화면 틀 */
// page(el, { top, tab, banner, cls }) → 본문 컨테이너를 돌려준다. top: topBar(...) HTML, tab: "home"|"speak"|"me"|null
export function page(el, { top = "", tab = null, banner = "", cls = "", bottom = "" } = {}) {
  document.body.classList.add("fx");
  document.body.classList.toggle("fx-tab", !!tab);
  el.className = "fx-page " + cls;
  el.innerHTML = `${banner}${top}<div class="fx-body"></div>${bottom ? `<div class="fx-bottom">${bottom}</div>` : ""}${tab ? tabBar(tab) : ""}`;
  bind(el);
  return el.querySelector(".fx-body");
}
// data-back · data-go="/경로" 버튼에 이동을 붙인다. 본문을 새로 그린 뒤 bind(본문)을 다시 부른다.
export function bind(root) {
  root.querySelectorAll("[data-back]").forEach((b) => (b.onclick = () => back()));
  root.querySelectorAll("[data-go]").forEach((b) => (b.onclick = (e) => { e.preventDefault(); go(b.dataset.go); }));
  return root;
}

// 상단 바 — 기본(뒤로가기·제목·단계) / 홈(어장 이름 + 오른쪽 아이콘)
export function topBar({ title = "", back: hasBack = true, step = "", right = "", close = false } = {}) {
  return `<header class="fx-top">
    ${hasBack ? `<button class="fx-icon-btn plain" data-back aria-label="뒤로가기">${icon(close ? "close" : "back")}</button>` : `<span class="fx-top-gap"></span>`}
    <h1 class="fx-top-title">${esc(title)}</h1>
    ${step ? `<span class="fx-step">${esc(step)}</span>` : right ? `<div class="fx-top-right">${right}</div>` : `<span class="fx-top-gap"></span>`}
  </header>`;
}
export const iconBtn = (name, label, attrs = "") => `<button class="fx-icon-btn" aria-label="${esc(label)}" ${attrs}>${icon(name)}</button>`;

// 하단 탭 바 — 홈 · 마이크(가운데 돌출) · 내 정보
export function tabBar(active) {
  // 디자인(12/19): 홈은 아이콘만, 내 정보는 광어 사진 동그라미. 글자는 화면 읽기용으로만 남긴다
  const item = (key, route, ic, label) =>
    `<a href="#${route}" class="fx-tab-item ${active === key ? "on" : ""}" aria-label="${label}" ${active === key ? 'aria-current="page"' : ""}>${ic === "avatar" ? `<span class="fx-tab-avatar"><img src="assets/ui/common/flatfish-photo.webp" alt=""></span>` : icon(ic, { size: 32 })}<span class="fx-sr">${label}</span></a>`;
  return `<nav class="fx-tabbar" aria-label="하단 메뉴">
    ${item("home", "/", "home", "홈")}
    <a href="#/s-04" class="fx-tab-mic ${active === "speak" ? "on" : ""}" aria-label="말하기"><span class="fx-mic">${icon("mic", { size: 26 })}</span><span>마이크</span></a>
    ${item("me", "/s-07", "avatar", "내 정보")}
  </nav>`;
}

/* ------------------------------------------------------------------ 부품 */
export const btn = (label, { kind = "primary", attrs = "", ic = "", full = true } = {}) =>
  `<button class="fx-btn ${kind} ${full ? "full" : ""}" ${attrs}>${ic ? icon(ic, { size: 20 }) : ""}<span>${esc(label)}</span></button>`;

export function field({ id, label = "", type = "text", value = "", placeholder = "", unit = "", help = "", error = "", attrs = "", action = "" }) {
  return `<label class="fx-field ${error ? "err" : ""}" for="${id}">
    ${label ? `<span class="fx-label">${esc(label)}</span>` : ""}
    <span class="fx-input-wrap"><input id="${id}" name="${id}" type="${type}" value="${esc(value)}" placeholder="${esc(placeholder)}" ${attrs}>${unit ? `<span class="fx-unit">${esc(unit)}</span>` : ""}${action}</span>
    ${error ? `<span class="fx-help err" role="alert">${esc(error)}</span>` : help ? `<span class="fx-help">${esc(help)}</span>` : ""}
  </label>`;
}

export function chips(name, options, selected, { multi = false } = {}) {
  return `<div class="fx-chips" role="${multi ? "group" : "radiogroup"}" data-chips="${esc(name)}">${options
    .map((o) => {
      const v = typeof o === "string" ? o : o.value, l = typeof o === "string" ? o : o.label;
      const on = multi ? (selected || []).includes(v) : selected === v;
      return `<button type="button" class="fx-chip ${on ? "on" : ""}" data-value="${esc(v)}" role="${multi ? "checkbox" : "radio"}" aria-checked="${on}">${esc(l)}</button>`;
    })
    .join("")}</div>`;
}
// 칩 눌렀을 때: onChips(root, "name", (value) => ...)
export function onChips(root, name, cb, { multi = false } = {}) {
  const box = root.querySelector(`[data-chips="${name}"]`);
  if (!box) return;
  box.querySelectorAll(".fx-chip").forEach((b) => (b.onclick = () => {
    if (multi) { b.classList.toggle("on"); b.setAttribute("aria-checked", b.classList.contains("on")); cb([...box.querySelectorAll(".fx-chip.on")].map((x) => x.dataset.value)); return; }
    box.querySelectorAll(".fx-chip").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-checked", x === b); });
    cb(b.dataset.value);
  }));
}

export const checkbox = (id, label, checked = false, { sub = "", link = "" } = {}) =>
  `<label class="fx-check"><input type="checkbox" id="${id}" ${checked ? "checked" : ""}><span class="fx-box">${icon("check", { size: 16 })}</span><span class="fx-check-text">${esc(label)}${sub ? `<small>${esc(sub)}</small>` : ""}</span>${link ? `<a class="fx-link small" href="${link}">보기</a>` : ""}</label>`;

export const toggle = (id, label, on = false, sub = "") =>
  `<label class="fx-toggle-row"><span>${esc(label)}${sub ? `<small>${esc(sub)}</small>` : ""}</span><input type="checkbox" role="switch" id="${id}" ${on ? "checked" : ""}><span class="fx-switch"></span></label>`;

export const card = (inner, cls = "") => `<section class="fx-card ${cls}">${inner}</section>`;

export const row = ({ title, sub = "", value = "", ic = "", go: to = "", attrs = "", chev = true }) =>
  `<button class="fx-row" ${to ? `data-go="${esc(to)}"` : ""} ${attrs}>${ic ? `<span class="fx-tile">${icon(ic)}</span>` : ""}<span class="fx-row-text"><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</span>${value ? `<span class="fx-row-value">${esc(value)}</span>` : ""}${chev ? icon("chevR", { size: 18, cls: "chev" }) : ""}</button>`;

export const badge = (text, kind = "") => `<span class="fx-badge ${kind}">${esc(text)}</span>`;
export const needsCheck = (label = "확인 필요") => `<span class="fx-badge warn">${esc(label)}</span>`;
export const example = (label = "예시") => `<span class="fx-badge example">${esc(label)}</span>`;

export function stepper(n, total) {
  return `<div class="fx-stepper" aria-label="${n} / ${total} 단계">${Array.from({ length: total }, (_, i) => `<span class="${i < n ? "on" : ""}"></span>`).join("")}</div>`;
}

export function stickyBanner(text, cta, to) {
  return `<div class="fx-sticky" role="status"><span>${esc(text)}</span><button class="fx-link" data-go="${esc(to)}">${esc(cta)}</button></div>`;
}

// 확인 창 (모달) — Promise<boolean|string>
export function confirmBox({ title = "", body = "", ok = "확인", cancel = "취소", danger = false, extra = "", sheet = false, stack = false } = {}) {
  return new Promise((resolve) => {
    const d = document.createElement("div");
    d.className = sheet ? "fx-dim bottom" : "fx-dim";
    d.innerHTML = `<div class="fx-modal" role="dialog" aria-modal="true" aria-labelledby="fx-mt">
      ${title ? `<h2 id="fx-mt">${esc(title)}</h2>` : ""}${body ? `<p>${body}</p>` : ""}${extra}
      <div class="fx-modal-btns ${stack ? "stack" : ""}">${cancel ? `<button class="fx-btn secondary" data-v="0">${esc(cancel)}</button>` : ""}<button class="fx-btn ${danger ? "danger" : "primary"}" data-v="1">${esc(ok)}</button></div></div>`;
    document.body.append(d);
    const close = (v) => { d.remove(); resolve(v); };
    d.querySelectorAll("[data-v]").forEach((b) => (b.onclick = () => close(b.dataset.v === "1")));
    d.onclick = (e) => { if (e.target === d && cancel) close(false); };
    d.querySelector('[data-v="1"]').focus({ focusVisible: false });
  });
}

// 아래에서 올라오는 시트 — 버튼 목록 중 하나를 고르면 그 값을 돌려준다
export function sheet({ title = "", items = [] }) {
  return new Promise((resolve) => {
    const d = document.createElement("div");
    d.className = "fx-dim bottom";
    d.innerHTML = `<div class="fx-sheet" role="dialog" aria-modal="true">${title ? `<h2>${esc(title)}</h2>` : ""}${items
      .map((it, i) => `<button class="fx-sheet-item" data-i="${i}">${it.ic ? icon(it.ic) : ""}<span>${esc(it.label)}</span></button>`).join("")}
      <button class="fx-btn secondary full" data-i="-1">닫기</button></div>`;
    document.body.append(d);
    d.querySelectorAll("[data-i]").forEach((b) => (b.onclick = () => { d.remove(); resolve(b.dataset.i === "-1" ? null : items[+b.dataset.i].value); }));
    d.onclick = (e) => { if (e.target === d) { d.remove(); resolve(null); } };
  });
}

export function snackbar(text, { action = "", onAction = null, ms = 3200 } = {}) {
  document.querySelector(".fx-snack")?.remove();
  const s = document.createElement("div");
  s.className = "fx-snack"; s.setAttribute("role", "status");
  s.innerHTML = `<span>${esc(text)}</span>${action ? `<button class="fx-link on-dark">${esc(action)}</button>` : ""}`;
  document.body.append(s);
  if (action) s.querySelector("button").onclick = () => { s.remove(); onAction?.(); };
  setTimeout(() => s.remove(), ms);
}

// 게스트가 가입이 필요한 동작을 눌렀을 때
export function guestGate(t = (k, d) => d) {
  return confirmBox({
    title: t("guest_gate_title", "회원가입하면 수조 정보가 저장돼요"),
    body: esc(t("guest_gate_body", "지금 넣은 마릿수와 가격은 가입 뒤에도 그대로 이어져요.")),
    ok: t("guest_gate_ok", "회원가입하고 저장하기"), cancel: t("guest_gate_cancel", "계속 둘러보기"), sheet: true, stack: true,
  }).then((ok) => { if (ok) go("/a-04"); return ok; });
}

// 인증번호 타이머 (mm:ss)
export function countdown(node, sec = 180, onEnd) {
  let left = sec;
  const tick = () => { node.textContent = `${String(Math.floor(left / 60)).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}`; if (left-- <= 0) { clearInterval(h); onEnd?.(); } };
  const h = setInterval(tick, 1000); tick();
  return () => clearInterval(h);
}

// 금액을 한글로 다시 읽기 (S-10 보험금)
export function wonKorean(n) {
  n = Math.floor(Number(n) || 0);
  if (!n) return "";
  const units = [["억", 1e8], ["만", 1e4]];
  let out = "";
  for (const [u, v] of units) { const q = Math.floor(n / v); if (q) { out += `${q.toLocaleString("ko-KR")}${u} `; n %= v; } }
  if (n) out += n.toLocaleString("ko-KR");
  return out.trim() + "원";
}

// 특보 단계 → 색 이름 (tokens.css --alert-pre/adv/warn)
export const ALERT_LEVELS = ["예비특보", "주의보", "경보"];
export const alertClass = (lv) => ({ 예비특보: "pre", 주의보: "adv", 경보: "warn" })[lv] || "";
export function stageBar(level) {
  return `<ol class="fx-stage" aria-label="현재 특보 단계">${ALERT_LEVELS.map((l) => `<li class="${alertClass(l)}" ${l === level ? 'aria-current="step"' : ""}>${l}</li>`).join("")}</ol>`;
}

// D-n (재난 종료일 + days)
export function dday(endDate, days = 10) {
  if (!endDate) return null;
  const end = new Date(endDate + "T00:00:00+09:00"); end.setDate(end.getDate() + days);
  const now = new Date(today() + "T00:00:00+09:00");
  return Math.round((end - now) / 86400e3);
}
