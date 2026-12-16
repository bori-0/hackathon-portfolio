/* 팀 편집툴 화면.
 * 홈(대시보드 + 체크리스트) · 역할 탭(project.json roles, 역할마다 도구) · 깃허브 · 설정
 * 서버: /api/* (console/main.py). 작업자 이름은 X-Member, 팀 PIN은 X-Console-Pin 머리글로 보낸다.
 */
"use strict";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const LS = {
  get: (k, d = null) => { try { const v = localStorage.getItem("tc." + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem("tc." + k, JSON.stringify(v)); } catch {} },
};

const S = {
  meta: null, spec: {}, members: [], me: LS.get("me"), checklist: null, health: null, activity: [], schedule: {}, git: null,
  open: new Set(), filters: LS.get("filters", { role: "", stage: "", owner: "", status: "open" }),
};

const STATUS = { done: "완료", partial: "일부", todo: "아직", manual: "사람 확인", skip: "건너뜀" };
const ROLE_ICON = { plan: "기획", ui: "디자인·프론트", design: "디자인", frontend: "프론트", app: "앱", backend: "백엔드", data: "데이터", ai: "AI" };
const rc = (id) => `--rc:var(--r-${ROLE_ICON[id] ? id : "etc"})`;

// ------------------------------------------------------------------ 서버 호출
// ------------------------------------------------------------------ 로딩 표시
// 요청이 0.25초 넘게 걸리면 상단 진행 막대 + '무엇을 기다리는지' 칩을 보여 준다.
// 버튼을 눌러 보낸 요청(GET 아닌 것)은 그 버튼에 빙글이를 달고 끝날 때까지 다시 못 누르게 한다.
const BUSY = { seq: 0, list: new Map(), timer: null, tick: null };
const BUSY_LABELS = [
  [/^\/api\/checklist$/, "체크리스트 확인 중"], [/^\/api\/checklist/, "체크리스트 저장 중"],
  [/^\/api\/git/, "깃허브 확인 중"], [/^\/api\/health/, "서버 상태 확인 중"], [/^\/api\/setup/, "연동 중"],
  [/^\/api\/ai/, "AI 답 기다리는 중"], [/^\/api\/(activity|schedule|presence|live|members)/, "새 소식 받는 중"],
  [/^\/api\/(spec|design|files|copy|decisions)/, "기획·디자인 파일 처리 중"], [/^\/api\/apitest|^\/api\/try/, "API 시험 중"],
];
function busyLabel(path, method) {
  const p = path.split("?")[0];
  const hit = BUSY_LABELS.find(([rx]) => rx.test(p));
  return hit ? hit[1] : (method === "GET" ? "불러오는 중" : "처리 중");
}
function busyEls() {
  let bar = document.getElementById("busy-bar"), chip = document.getElementById("busy");
  const top = document.querySelector("header.top");
  if (!bar && top) { bar = document.createElement("div"); bar.id = "busy-bar"; bar.className = "busy-bar"; top.append(bar); }
  if (!chip) {
    const clock = document.getElementById("clock");
    if (clock) { chip = document.createElement("div"); chip.id = "busy"; chip.className = "busy"; chip.setAttribute("role", "status"); clock.before(chip); }
  }
  return { bar, chip };
}
function busyRender() {
  const { bar, chip } = busyEls();
  const now = Date.now();
  const shown = [...BUSY.list.values()].filter((b) => now - b.t0 >= 250).sort((a, b) => a.t0 - b.t0);
  const on = shown.length > 0;
  bar?.classList.toggle("on", on);
  if (chip) {
    chip.classList.toggle("on", on);
    if (on) {
      const first = shown[0], sec = Math.floor((now - first.t0) / 1000);
      chip.innerHTML = `<span class="spin"></span><span>${esc(first.label)}${sec >= 2 ? ` · ${sec}초` : ""}${shown.length > 1 ? ` <span class="faint">+${shown.length - 1}</span>` : ""}</span>`;
      chip.title = shown.map((b) => `${b.label} — ${b.path} (${Math.floor((now - b.t0) / 1000)}초)`).join("\n");
    }
  }
  if (BUSY.list.size && !BUSY.tick) BUSY.tick = setInterval(busyRender, 500);
  if (!BUSY.list.size && BUSY.tick) { clearInterval(BUSY.tick); BUSY.tick = null; }
}
function busyStart(path, method) {
  const id = ++BUSY.seq;
  const b = { path, label: busyLabel(path, method), t0: Date.now(), btn: null };
  const a = document.activeElement;
  if (method !== "GET" && a && a.tagName === "BUTTON" && !a.disabled && !a.classList.contains("is-busy")) {
    b.btn = a; a.classList.add("is-busy"); a.disabled = true; a.setAttribute("aria-busy", "true");
  }
  BUSY.list.set(id, b);
  clearTimeout(BUSY.timer);
  BUSY.timer = setTimeout(busyRender, 260);
  return id;
}
function busyEnd(id) {
  const b = BUSY.list.get(id);
  BUSY.list.delete(id);
  if (b?.btn) { b.btn.classList.remove("is-busy"); b.btn.disabled = false; b.btn.removeAttribute("aria-busy"); }
  busyRender();
}

async function api(path, opts = {}) {
  const id = busyStart(path, (opts.method || "GET").toUpperCase());
  try { return await apiRaw(path, opts); } finally { busyEnd(id); }
}

async function apiRaw(path, { method = "GET", body } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (S.me) headers["X-Member"] = encodeURIComponent(S.me);
  const pin = LS.get("pin");
  if (pin) headers["X-Console-Pin"] = pin;
  let r;
  try {
    r = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch (e) {
    throw new Error("편집툴 서버에 연결하지 못했어요. 팀 서버 컴퓨터가 켜져 있는지 확인해 주세요");
  }
  let data = null;
  try { data = await r.json(); } catch {}
  if (r.status === 401 && path !== "/api/auth") { await askPin(); return api(path, { method, body }); }
  if (r.ok && method === "POST" && /^\/api\/(design|ai\/prompts|ai\/evals$|spec|decisions\/export)/.test(path) && S.git?.protected
      && !isLead() && Date.now() - (S.warnedMain || 0) > 60000) {
    S.warnedMain = Date.now();
    setTimeout(() => toast("지금 main 브랜치에 파일을 저장하고 있어요. 위쪽 브랜치 칩에서 작업 브랜치를 만들어 주세요", true), 300);
  }
  if (!r.ok) {
    const err = new Error((data && data.detail) || `오류 ${r.status}`);
    err.data = data; err.status = r.status;
    throw err;
  }
  return data;
}

function toast(msg, bad = false) {
  const t = document.createElement("div");
  t.className = "toast" + (bad ? " bad" : "");
  t.textContent = msg;
  $("#toasts").append(t);
  setTimeout(() => t.remove(), bad ? 6000 : 2800);
}

async function guard(fn, okMsg) {
  try { const r = await fn(); if (okMsg) toast(okMsg); return r; }
  catch (e) { toast(e.message, true); return null; }
}

function modal(html, { wide = false } = {}) {
  const bg = document.createElement("div");
  bg.className = "modal-bg";
  bg.innerHTML = `<div class="modal${wide ? " wide" : ""}">${html}</div>`;
  document.body.append(bg);
  bg.addEventListener("click", (e) => { if (e.target === bg && !bg.dataset.locked) bg.remove(); });
  return bg;
}
// Esc는 맨 위 창만, 탭을 옮기면 열린 창을 모두 닫는다 (PIN 창은 잠금이라 유지)
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { const all = $$(".modal-bg:not([data-locked])"); all[all.length - 1]?.remove(); } });
window.addEventListener("hashchange", () => $$(".modal-bg:not([data-locked])").forEach((m) => m.remove()));

let pinPromise = null;
function askPin() {
  if (pinPromise) return pinPromise;
  pinPromise = new Promise((resolve) => {
    const m = modal(`<h2>팀 PIN</h2>
      <p class="muted">이 편집툴은 우리 팀만 열 수 있어요. 팀 서버 컴퓨터의 <b>설정</b> 탭(또는 터미널)에 보이는 6자리 PIN을 넣어 주세요.</p>
      <input id="pin-in" inputmode="numeric" maxlength="12" placeholder="000000" autofocus>
      <div class="row"><span class="bad-t small" id="pin-err"></span><button class="btn primary right" id="pin-ok">열기</button></div>`);
    m.dataset.locked = "1";
    const go = async () => {
      const pin = $("#pin-in", m).value.trim();
      const r = await fetch("/api/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pin }) });
      if (r.ok) { LS.set("pin", pin); m.remove(); pinPromise = null; resolve(); }
      else $("#pin-err", m).textContent = "PIN이 맞지 않아요";
    };
    $("#pin-ok", m).onclick = go;
    $("#pin-in", m).onkeydown = (e) => { if (e.key === "Enter") go(); };
  });
  return pinPromise;
}

// ------------------------------------------------------------------ 도우미
const member = (name) => S.members.find((m) => m.name === name);
function avatar(name, lg = false) {
  const m = member(name);
  const inner = m && m.avatar_url ? `<img src="${esc(m.avatar_url)}&s=80" alt="">` : esc((name || "?").slice(0, 1));
  return `<span class="avatar${lg ? " lg" : ""}">${inner}</span>`;
}
const roleOf = (id) => (S.spec.roles || []).find((r) => r.id === id) || { id, label: ROLE_ICON[id] || id, tools: [] };
const roleChip = (id) => `<span class="chip role" style="${rc(id)}">${esc(roleOf(id).label)}</span>`;
const pct = (n) => `${Math.round(n)}%`;
const fmtTime = (iso) => { const d = new Date(iso); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const fmtDay = (iso) => { const d = new Date(iso); return `${d.getMonth() + 1}/${d.getDate()}`; };

/** 팀원 브라우저에서 'localhost'는 자기 노트북이다 → 팀 서버 주소로 바꿔 준다. */
function reachable(url) {
  if (!url) return url;
  if (S.meta && !S.meta.local) return url.replace(/\/\/(localhost|127\.0\.0\.1)(?=[:/]|$)/, "//" + location.hostname);
  return url;
}

function copy(text, msg = "복사했어요") {
  const done = () => toast(msg);
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, () => fallback());
  else fallback();
  function fallback() {
    const t = document.createElement("textarea");
    t.value = text; document.body.append(t); t.select();
    try { document.execCommand("copy"); done(); } catch { toast("복사하지 못했어요. 직접 선택해 복사해 주세요", true); }
    t.remove();
  }
}

/** 아주 작은 마크다운 → HTML (제목, 목록, 표, 코드, 굵게, 링크, 인용) */
function md(src) {
  const lines = String(src || "").replace(/\r/g, "").split("\n");
  let out = "", list = null, inCode = false, code = [], table = [];
  const inline = (s) => esc(s).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+|[^)\s]+\.md)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  const flushList = () => { if (list) { out += `</${list}>`; list = null; } };
  const flushTable = () => {
    if (!table.length) return;
    const rows = table.filter((r) => !/^\s*\|?\s*:?-{2,}/.test(r));
    out += "<table>" + rows.map((r, i) => "<tr>" + r.replace(/^\s*\||\|\s*$/g, "").split("|")
      .map((c) => (i === 0 ? `<th>${inline(c.trim())}</th>` : `<td>${inline(c.trim())}</td>`)).join("") + "</tr>").join("") + "</table>";
    table = [];
  };
  for (const l of lines) {
    if (l.startsWith("```")) { if (inCode) { out += `<pre>${esc(code.join("\n"))}</pre>`; code = []; } flushList(); flushTable(); inCode = !inCode; continue; }
    if (inCode) { code.push(l); continue; }
    if (/^\s*\|/.test(l)) { flushList(); table.push(l); continue; } else flushTable();
    let m;
    if ((m = l.match(/^(#{1,4})\s+(.*)/))) { flushList(); out += `<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`; }
    else if ((m = l.match(/^\s*[-*]\s+(\[[ xX]\]\s+)?(.*)/))) { if (list !== "ul") { flushList(); out += "<ul>"; list = "ul"; } out += `<li>${m[1] ? (m[1].includes("x") || m[1].includes("X") ? "☑ " : "☐ ") : ""}${inline(m[2])}</li>`; }
    else if ((m = l.match(/^\s*\d+\.\s+(.*)/))) { if (list !== "ol") { flushList(); out += "<ol>"; list = "ol"; } out += `<li>${inline(m[1])}</li>`; }
    else if ((m = l.match(/^>\s?(.*)/))) { flushList(); out += `<blockquote>${inline(m[1])}</blockquote>`; }
    else if (!l.trim()) { flushList(); }
    else { flushList(); out += `<p>${inline(l)}</p>`; }
  }
  flushList(); flushTable();
  if (inCode) out += `<pre>${esc(code.join("\n"))}</pre>`;
  return `<div class="md">${out}</div>`;
}

// ------------------------------------------------------------------ 데이터 불러오기
async function loadMeta() {
  S.meta = await api("/api/meta");
  S.spec = S.meta.spec || {};
  document.title = `${S.spec.title || "팀"} · 편집툴`;
  $("#title").textContent = `${S.spec.title || "팀"} 편집툴`;
  $("#oneliner").textContent = S.spec.one_liner || "";
}
async function loadMembers() { S.members = (await guard(() => api("/api/members"))) || S.members; }
async function loadChecklist() { const r = await guard(() => api("/api/checklist")); if (r) S.checklist = r; }
async function loadHealth() { const r = await guard(() => api("/api/health")); if (r) S.health = r; renderDots(); }
async function loadActivity() { S.activity = (await guard(() => api("/api/activity?limit=40"))) || []; }

function applyTheme() {
  const pref = (member(S.me) || {}).prefs?.theme || LS.get("theme", "system");
  const dark = pref === "dark" || (pref === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}

// ------------------------------------------------------------------ 상단
function renderMe() {
  const m = member(S.me);
  $("#me-btn").innerHTML = S.me ? `${avatar(S.me)}<span>${esc(S.me)}</span>${m && m.github ? `<span class="faint small">@${esc(m.github)}</span>` : ""}`
    : `<span class="avatar">?</span><span>작업자 고르기</span>`;
}

function renderDots() {
  const h = S.health;
  if (!h) return;
  const d = (name, x, label) => x ? `<span class="dot ${x.ok ? (x.mock ? "warn" : "ok") : "bad"}" title="${esc(label)}">${name}</span>` : "";
  $("#dots").innerHTML = d("DB", h.db, h.db.ok ? "공유 DB 접속됨" : h.db.msg) + d("서버", h.service, h.service ? (h.service.ok ? "서비스 백엔드 켜짐" : "서비스 백엔드 꺼짐") : "")
    + d("화면", h.frontend, "프론트 화면") + d("앱", h.app, "앱 개발 서버")
    + (h.env_missing?.length ? `<span class="dot warn" title=".env에 비어 있는 값: ${esc(h.env_missing.join(", "))}">.env</span>` : "");
}

function renderClock() {
  const ev = S.schedule || {};
  checkAlerts();
  const el = $("#clock");
  if (!ev.end) { el.innerHTML = ""; return; }
  const now = Date.now(), start = Date.parse(ev.start || 0), end = Date.parse(ev.end);
  const target = now < start ? start : end;
  let diff = Math.max(0, target - now);
  const d = Math.floor(diff / 864e5); diff -= d * 864e5;
  const hh = Math.floor(diff / 36e5), mm = Math.floor((diff % 36e5) / 6e4), ss = Math.floor((diff % 6e4) / 1e3);
  const t = `${d ? d + "일 " : ""}${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
  const label = now < start ? "시작까지" : now > end ? "종료" : "제출까지";
  el.className = "clock" + (now >= start && end - now < 3 * 36e5 ? " urgent" : "");
  el.innerHTML = `<b>${now > end ? "끝!" : t}</b><small>${esc(ev.name || "")} ${label}</small>`;
}

function renderTabs() {
  const route = parseRoute();
  const sum = S.checklist?.summary;
  const tab = (href, label, on, extra = "", style = "") => `<a href="${href}" class="${on ? "on" : ""}" style="${style}">${extra}${esc(label)}</a>`;
  let html = tab("#/home", "홈", route.page === "home") + tab("#/preview", "미리보기", route.page === "preview");
  for (const r of S.spec.roles || []) {
    const p = sum?.by_role.find((x) => x.id === r.id);
    html += tab(`#/role/${r.id}`, r.label, route.page === "role" && route.role === r.id,
      `<span class="rdot"></span>`, rc(r.id)).replace("</a>", p ? ` <span class="pct">${p.pct}%</span></a>` : "</a>");
  }
  html += tab("#/git", "깃허브", route.page === "git") + tab("#/settings", "설정", route.page === "settings");
  $("#tabs").innerHTML = html;
}

// ------------------------------------------------------------------ 브랜치 (작업 전에 먼저)
async function loadGit() {
  if (!S.meta?.local) return;
  try { S.git = await api("/api/git/status"); } catch { S.git = null; }
  renderBranch();
}
function renderBranch() {
  const el = $("#branch");
  if (!el) return;
  if (!S.meta?.local || !S.git) { el.innerHTML = ""; return; }
  el.innerHTML = `<button class="chip ${S.git.protected ? "bad-chip" : ""}" data-act="branch" title="브랜치 바꾸기·만들기">⎇ ${esc(S.git.branch)}${S.git.files?.length ? ` · 변경 ${S.git.files.length}` : ""}</button>`;
}
const isLead = () => !!S.spec?.lead && S.me === S.spec.lead;

function branchModal(force = false) {
  if (!S.git) return;
  const mine = (S.checklist?.items || []).filter((i) => i.owner === S.me && i.branch && !["done", "skip"].includes(i.status));
  const others = (S.git.branches || []).filter((b) => !["main", "master"].includes(b));
  const kinds = ["feat", "fix", "design", "data", "ai", "docs", "chore"];
  const m = modal(`<h2>어느 브랜치에서 작업할까요?</h2>
    <p class="muted small">${S.git.protected ? "지금 <b>main</b>이에요. main은 팀이 같이 쓰는 완성본이라 직접 고치지 않아요 (CLAUDE.md 2번). 작업 브랜치를 먼저 골라 주세요."
      : `지금 <b>${esc(S.git.branch)}</b>에서 작업 중이에요.`}</p>
    ${others.length ? `<h4>① 내 브랜치에서 이어서</h4><div class="row"><select id="bm-sw" style="flex:1">${others.map((b) => `<option ${b === S.git.branch ? "selected" : ""}>${esc(b)}</option>`).join("")}</select>
      <button class="btn" id="bm-go">이 브랜치로</button></div>` : ""}
    <h4>${others.length ? "②" : "①"} 새 브랜치 만들기</h4>
    ${mine.length ? `<div class="row small">추천: ${mine.slice(0, 4).map((i) => `<button class="btn sm" data-sug="${esc(i.branch)}">${esc(i.branch)}</button>`).join("")}</div>` : ""}
    <div class="row"><select id="bm-kind">${kinds.map((k) => `<option>${k}</option>`).join("")}</select>/<input id="bm-name" placeholder="chat-api" style="flex:1"><button class="btn primary" id="bm-new">만들기</button></div>
    <div class="faint small">지금 바뀐 파일은 새 브랜치로 같이 옮겨가요.</div>
    <div class="row">${S.git.protected && isLead() ? `<button class="btn" id="bm-main" title="GitHub·서버 담당: main에서 바로 편집·기록">main에서 편집 (담당)</button>` : ""}
      <button class="btn ghost right" id="bm-skip">${S.git.protected ? "둘러보기만 할게요" : "닫기"}</button></div>`);
  const done = async (path, body, msg) => {
    if (await guard(() => api(path, { method: "POST", body }), msg)) { m.remove(); await loadGit(); render(); }
  };
  $("#bm-go", m) && ($("#bm-go", m).onclick = () => done("/api/git/switch", { name: $("#bm-sw", m).value }, "브랜치를 옮겼어요"));
  $$("[data-sug]", m).forEach((b) => (b.onclick = () => { const [k, ...rest] = b.dataset.sug.split("/"); $("#bm-kind", m).value = kinds.includes(k) ? k : "feat"; $("#bm-name", m).value = rest.join("/") || k; }));
  $("#bm-new", m).onclick = () => done("/api/git/branch", { name: `${$("#bm-kind", m).value}/${$("#bm-name", m).value.trim()}` }, "브랜치를 만들었어요");
  $("#bm-skip", m).onclick = () => { sessionStorage.setItem("tc.browseOnly", "1"); m.remove(); };
  $("#bm-main", m) && ($("#bm-main", m).onclick = () => { sessionStorage.setItem("tc.browseOnly", "1"); m.remove(); toast("main 편집 모드예요. 깃허브 탭에서 main에 바로 기록·업로드할 수 있어요 (담당만)"); });
}

// ------------------------------------------------------------------ 일정 · 알림 (타임아웃)
async function loadSchedule() { S.schedule = (await guard(() => api("/api/schedule"))) || S.spec.event || {}; }
function checkAlerts() {
  const ev = S.schedule || {};
  const now = Date.now();
  const targets = [...(ev.milestones || []).map((m) => ({ at: m.at, label: m.label })),
    ...Object.entries(ev.stage_deadlines || {}).map(([k, v]) => ({ at: v, label: `${k} 단계 마감` })),
    ...(ev.end ? [{ at: ev.end, label: "제출" }] : [])];
  for (const t of targets) {
    const at = Date.parse(t.at);
    if (!at) continue;
    for (const min of ev.alerts || [30, 10]) {
      const key = `tc.alert.${t.at}.${t.label}.${min}`;
      if (now >= at - min * 6e4 && now < at && !sessionStorage.getItem(key)) {
        sessionStorage.setItem(key, "1");
        notify(`⏰ ${t.label}까지 ${min}분 남았어요`);
      }
    }
    const key = `tc.alert.${t.at}.${t.label}.over`;
    if (now >= at && now < at + 6e4 && !sessionStorage.getItem(key)) { sessionStorage.setItem(key, "1"); notify(`⏰ ${t.label} 시간이에요`); }
  }
}
function notify(msg) {
  toast(msg, true);
  try { if (window.Notification && Notification.permission === "granted") new Notification(msg); } catch {}
}

// ------------------------------------------------------------------ 라우팅
function parseRoute() {
  const p = location.hash.replace(/^#\/?/, "").split("/");
  if (p[0] === "role") return { page: "role", role: p[1], tool: p[2] };
  if (["git", "settings", "home", "preview"].includes(p[0])) return { page: p[0] };
  return { page: (member(S.me) || {}).prefs?.start || "home" };
}

async function render() {
  renderTabs();
  const r = parseRoute();
  const main = $("#main");
  if (r.page === "home") return renderHome(main);
  if (r.page === "preview") return renderPreviewPage(main);
  if (r.page === "role") return renderRole(main, r.role, r.tool);
  if (r.page === "git") return renderGit(main);
  if (r.page === "settings") return renderSettings(main);
}

// ------------------------------------------------------------------ 홈
function renderHome(main) {
  const c = S.checklist, h = S.health;
  if (!c) { main.innerHTML = `<div class="empty loading">체크리스트를 불러오는 중…</div>`; return; }
  const sum = c.summary;
  const mine = c.items.filter((i) => i.owner && i.owner === S.me && i.status !== "done");
  const ev = S.schedule || {};
  const ms = [...(ev.milestones || [])].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const nextIdx = ms.findIndex((m) => Date.parse(m.at) > Date.now());
  const banners = [];
  if (!S.spec.lead) banners.push(`<div class="banner info"><b>GitHub·서버 담당</b>을 정해 주세요 — 초기 세팅(DB·GitHub·VS Code)을 하고 main 편집·PR 병합 버튼을 가져요. <a href="#/settings">설정 탭에서 고르기</a></div>`);
  if (!c.db_ok) banners.push(`<div class="banner warn"><b>혼자 모드 (공유 DB 없음)</b> — 이 노트북 안에서만 저장돼요. GitHub·서버 담당은 아래 체크리스트 <b>초기 세팅 → DB 연동</b>의 [DB 주소 넣기]로, 팀원은 GitHub·서버 담당에게 받은 주소를 <code>.env</code>의 DATABASE_URL에 넣으면 팀과 실시간으로 맞춰져요.</div>`);
  if (h && h.env_missing?.length) banners.push(`<div class="banner warn">.env에 비어 있는 값: <b>${esc(h.env_missing.join(", "))}</b> — .env.example을 보고 채워 주세요 (Git에는 올리지 않아요).</div>`);
  for (const [stage, at] of Object.entries(ev.stage_deadlines || {})) {
    const left = c.items.filter((i) => i.stage === stage && !["done", "skip"].includes(i.status)).length;
    if (left && Date.parse(at) < Date.now())
      banners.push(`<div class="banner bad"><b>${esc(stage)}</b> 단계 마감(${fmtDay(at)} ${fmtTime(at)})이 지났는데 ${left}개 남았어요. 꼭 필요하지 않은 항목은 펼쳐서 <b>건너뛰기</b> 하세요.</div>`);
  }
  if (!S.me) banners.push(`<div class="banner info">위쪽 <b>작업자 고르기</b>에서 내 이름을 고르면 내 할 일과 이력이 보여요.</div>`);

  const health = h ? [
    ["공유 DB", h.db.ok, h.db.ok ? "접속됨" : h.db.msg],
    h.service && ["서비스 백엔드", h.service.ok, h.service.ok ? `${h.service.ms}ms${h.service.mock ? " · mock" : ""}` : "꺼짐"],
    h.frontend && ["프론트 화면", h.frontend.ok, h.frontend.ok ? "열림" : "꺼짐"],
    h.app && ["앱 개발 서버", h.app.ok, h.app.ok ? "열림" : "꺼짐"],
    ["깃허브(gh)", c.gh, c.gh ? "PR 읽는 중" : "gh 로그인 안 됨"],
  ].filter(Boolean) : [];

  main.innerHTML = `${banners.join("")}
  <div class="grid g-dash">
    <section class="card c3">
      <div class="card-h"><h3>전체 진행</h3><span class="help" title="완료=1, 일부=0.5로 계산. 자동 확인 + 사람 확인 결과">?</span></div>
      <div class="big">${sum.pct}%</div>
      <div class="muted small" style="margin:6px 0 12px">${sum.done} / ${sum.total} 항목 완료${sum.skipped ? ` · 건너뜀 ${sum.skipped}` : ""}</div>
      ${sum.by_stage.filter((s) => s.total).map((s) => `<div class="row small" style="margin-bottom:6px"><span style="width:56px">${esc(s.stage)}</span>
        <div class="bar" style="flex:1"><i style="width:${s.pct}%"></i></div><span class="faint" style="width:34px;text-align:right">${s.pct}%</span></div>`).join("")}
    </section>
    <section class="card c5">
      <div class="card-h"><h3>역할별</h3><span class="faint small">누르면 그 역할 탭으로</span></div>
      ${sum.by_role.map((r) => `<div class="rolebar" style="${rc(r.id)}" data-go="#/role/${r.id}"><b>${esc(r.label)}</b>
        <div class="bar"><i style="width:${r.pct}%"></i></div><span class="n">${r.done}/${r.total} · ${r.pct}%</span></div>`).join("")}
    </section>
    <section class="card c4">
      <div class="card-h"><h3>일정</h3></div>
      ${ms.length ? `<div class="ms">${ms.map((m, i) => `<div class="${i < (nextIdx < 0 ? ms.length : nextIdx) ? "past" : i === nextIdx ? "next" : ""}">
        <span class="faint" style="width:76px">${fmtDay(m.at)} ${fmtTime(m.at)}</span><span>${esc(m.label)}</span></div>`).join("")}</div>`
        : `<div class="faint">설정 탭 '일정'에서 마일스톤을 넣으면 여기에 보여요</div>`}
    </section>

    <section class="card c4">
      <div class="card-h"><h3>내 할 일</h3><span class="faint small">${esc(S.me || "작업자 미선택")}</span></div>
      ${mine.length ? mine.slice(0, 8).map((i) => `<div class="row" style="margin-bottom:6px"><span class="pill ${i.status}">${STATUS[i.status]}</span>
        <a href="#/role/${i.role}" data-open="${esc(i.id)}" style="flex:1;min-width:0">${esc(i.title)}</a></div>`).join("")
        : `<div class="faint">${S.me ? "맡은 일이 없거나 다 끝났어요. 아래 체크리스트에서 담당을 골라 보세요" : "작업자를 고르면 보여요"}</div>`}
    </section>
    <section class="card c4">
      <div class="card-h"><h3>상태</h3><button class="btn sm right" data-act="refresh">다시 확인</button></div>
      <div class="kv-list">${health.map(([k, okv, v]) => `<span class="dot ${okv ? "ok" : "bad"}">${esc(k)}</span><span class="muted small">${esc(v)}</span>`).join("")}</div>
    </section>
    <section class="card c4">
      <div class="card-h"><h3>최근 활동</h3></div>
      <div class="feed">${S.activity.length ? S.activity.map((a) => `<div><time>${fmtTime(a.at)}</time><b>${esc(a.member || "-")}</b><span>${esc(a.text)}</span></div>`).join("")
        : `<span class="faint">아직 기록이 없어요</span>`}</div>
    </section>
    <section class="card c12">
      <div class="card-h"><h3>팀</h3><span class="faint small">역할·GitHub 연결은 설정 탭에서</span></div>
      <div class="team">${S.members.map((m) => {
        const open = c.items.filter((i) => i.owner === m.name && i.status !== "done").length;
        return `<div class="m">${avatar(m.name)}<div><b>${esc(m.name)}</b><small>${(m.roles || []).map((r) => esc(roleOf(r).label)).join(" · ") || "역할 없음"} · 남은 일 ${open}</small></div></div>`;
      }).join("") || `<span class="faint">설정 탭에서 팀원을 추가해 주세요</span>`}</div>
    </section>
  </div>
  <section class="card" style="margin-top:14px"><div class="card-h"><h2>완성 체크리스트</h2>
    <span class="help" title="항목마다 '무엇이 있으면 끝났는지'를 자동으로 확인해요. 사람이 확인할 항목은 펼쳐서 완료를 눌러요">?</span>
    <button class="btn sm primary right" data-act="integrate" title="남은 일·mock API·피드백·안 쓴 이미지를 모아 AI 명령 하나로">통합 명령 만들기</button>
    <button class="btn sm" data-act="add-item">+ 할 일 추가</button></div>
    <div id="cl"></div></section>`;
  renderChecklistInto($("#cl"), null);
}

// ------------------------------------------------------------------ 체크리스트 (홈·역할 탭 공용)
function ownerSelect(it) {
  const opts = [`<option value="">담당 없음</option>`, ...S.members.map((m) => `<option ${it.owner === m.name ? "selected" : ""}>${esc(m.name)}</option>`)];
  return `<select data-owner="${esc(it.id)}" title="담당자">${opts.join("")}</select>`;
}

function itemHTML(it) {
  const open = S.open.has(it.id);
  const checks = it.checks.filter((c) => c.check !== "manual");
  return `<div class="item ${it.status} ${open ? "open" : ""}" data-item="${esc(it.id)}">
    <div class="item-h" data-toggle="${esc(it.id)}">
      <span class="pill ${it.status}">${STATUS[it.status]}</span>
      <span class="t"><b>${esc(it.title)}</b>${it.choice && typeof choiceInline === "function" ? " " + choiceInline(it) : ""}${it.status === "skip" ? ` <span class="faint small">· ${esc(it.skip_reason)}</span>` : it.manual ? ` <span class="faint small">· ${esc(it.updated_by || "")} 표시</span>` : ""}</span>
      <span class="hide-s hide-r">${roleChip(it.role)}</span>
      <span class="hide-s">${it.prs.map((p) => `<a class="chip" href="${esc(p.url)}" target="_blank" rel="noopener" title="자동 검사: ${p.checks === "ok" ? "통과" : p.checks === "fail" ? "실패" : p.checks === "running" ? "도는 중" : "없음"}">PR #${p.number} ${p.state}${p.checks === "ok" ? " ✔" : p.checks === "fail" ? " ✘" : p.checks === "running" ? " …" : ""}</a>`).join(" ")}</span>
      <span class="hide-s" onclick="event.stopPropagation()">${ownerSelect(it)}</span>
      <span class="chev">›</span>
    </div>
    ${open ? `<div class="item-b">
      ${it.explain ? `<div class="muted">${esc(it.explain)}</div>` : ""}
      ${it.choice && typeof choiceBody === "function" ? choiceBody(it) : ""}
      ${typeof actionsHTML === "function" ? actionsHTML(it) : ""}
      ${it.steps.length ? `<div><h4>순서</h4><div class="steps">${it.steps.map((s, i) => `<label class="${s.auto ? "auto" : ""}">
        <input type="checkbox" data-step="${esc(it.id)}" data-i="${i}" ${s.done ? "checked" : ""} ${s.auto ? "disabled title='자동 확인'" : ""}> <span>${esc(s.text)}${s.auto ? " <span class='faint small'>(자동)</span>" : ""}</span></label>`).join("")}</div></div>` : ""}
      ${checks.length ? `<div><h4>자동 확인</h4><div class="checks">${checks.map((c) => `<span class="chip" title="${esc(c.check)}">${c.ok === true ? "✔" : c.ok === false ? "✘" : "?"} ${esc(c.why)}</span>`).join("")}</div></div>` : ""}
      ${it.ai_prompt ? `<div class="prompt-box"><div class="row" style="margin-bottom:6px"><h4>AI 코딩 도구에 붙여 넣을 명령</h4>
        <button class="btn sm primary right" data-copy-prompt="${esc(it.id)}">명령 복사</button>${S.meta.local ? `<button class="btn sm" data-claude-item="${esc(it.id)}" title="VS Code의 Claude Code 채팅 입력칸에 넣어요. 확인·수정 후 직접 보내요">Claude Code에 붙여넣기</button>` : ""}</div><pre>${esc(it.ai_prompt)}</pre></div>` : ""}
      <div class="row"><h4 style="margin-right:6px">사람 확인</h4>
        ${["done", "partial", "todo"].map((s) => `<button class="btn sm ${it.manual === s ? "primary" : ""}" data-manual="${esc(it.id)}" data-v="${s}">${STATUS[s]}</button>`).join("")}
        <button class="btn sm ghost" data-manual="${esc(it.id)}" data-v="">자동 판단</button>
        ${it.status === "skip" ? `<button class="btn sm" data-manual="${esc(it.id)}" data-v="">건너뛰기 취소</button>`
          : `<button class="btn sm" data-skip="${esc(it.id)}" title="이 프로젝트에선 생략 (진행률·통합 명령에서 빠짐)">건너뛰기</button>`}
        ${it.source === "added" ? `<button class="btn sm danger right" data-del-item="${esc(it.id)}" data-title="${esc(it.title)}">삭제</button>` : ""}
      </div>
      <div class="row"><input style="flex:1" placeholder="메모 (막힌 점, 링크 등)" data-note-in="${esc(it.id)}" value="${esc(it.note)}">
        <button class="btn sm" data-note="${esc(it.id)}">메모 저장</button></div>
    </div>` : ""}
  </div>`;
}

function renderChecklistInto(box, roleId) {
  const c = S.checklist;
  const f = S.filters;
  let items = c.items.filter((i) => !roleId || i.role === roleId);
  if (!roleId && f.role) items = items.filter((i) => i.role === f.role);
  if (f.stage) items = items.filter((i) => i.stage === f.stage);
  if (f.owner === "me") items = items.filter((i) => i.owner === S.me);
  if (f.owner === "none") items = items.filter((i) => !i.owner);
  if (f.status === "open") items = items.filter((i) => !["done", "skip"].includes(i.status));
  const sel = (key, opts) => `<select data-filter="${key}">${opts.map(([v, l]) => `<option value="${esc(v)}" ${f[key] === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
  const filters = `<div class="filters">
    ${roleId ? "" : sel("role", [["", "모든 역할"], ...(S.spec.roles || []).map((r) => [r.id, r.label])])}
    ${sel("stage", [["", "모든 단계"], ...c.stages.map((s) => [s, s])])}
    ${sel("owner", [["", "모든 담당"], ["me", "내 것만"], ["none", "담당 없음"]])}
    ${sel("status", [["open", "안 끝난 것"], ["", "전부"]])}
    <span class="faint small">${items.length}개</span></div>`;
  const groups = c.stages.map((s) => {
    const list = items.filter((i) => i.stage === s);
    const all = c.items.filter((i) => i.stage === s && (!roleId || i.role === roleId));
    if (!all.length) return "";
    const done = all.filter((i) => i.status === "done").length;
    const live = all.filter((i) => i.status !== "skip");
    const dl = (S.schedule.stage_deadlines || {})[s];
    const over = dl && Date.parse(dl) < Date.now() && done < live.length;
    return `<div class="stage"><div class="stage-h"><h3>${esc(s)}</h3><div class="bar"><i style="width:${live.length ? (100 * done) / live.length : 100}%"></i></div>
      <span class="faint small">${done}/${live.length}${all.length > live.length ? ` · 건너뜀 ${all.length - live.length}` : ""}</span>
      ${dl ? `<span class="small ${over ? "bad-t" : "faint"}">마감 ${fmtDay(dl)} ${fmtTime(dl)}${over ? " · 시간 초과" : ""}</span>` : ""}</div>
      ${list.map(itemHTML).join("") || `<div class="faint small" style="padding:4px 2px">보이는 항목 없음 (필터 확인)</div>`}</div>`;
  }).join("");
  box.innerHTML = filters + (groups || `<div class="empty">항목이 없어요</div>`);
}

function rerenderChecklists() {
  const r = parseRoute();
  if (r.page === "home" && $("#cl")) renderChecklistInto($("#cl"), null);
  if (r.page === "role" && $("#role-cl")) renderChecklistInto($("#role-cl"), r.role);
}

async function setItem(body, msg) {
  const r = await guard(() => api("/api/checklist/state", { method: "POST", body }), msg);
  if (r) { await loadChecklist(); rerenderChecklists(); renderTabs(); }
}

// ------------------------------------------------------------------ 역할 탭
const TOOLS = {};
function renderRole(main, roleId, toolId) {
  const role = roleOf(roleId);
  const tools = (role.tools || []).filter((t) => TOOLS[t]);
  const tool = tools.includes(toolId) ? toolId : tools[0];
  const p = S.checklist?.summary.by_role.find((x) => x.id === roleId) || { pct: 0, done: 0, total: 0 };
  const people = S.members.filter((m) => (m.roles || []).includes(roleId));
  main.innerHTML = `<div class="role-head" style="${rc(roleId)}">
      <span class="rdot" style="width:14px;height:14px"></span><h2>${esc(role.label)}</h2>
      <div class="bar"><i style="width:${p.pct}%"></i></div><span class="muted">${p.done}/${p.total} · ${p.pct}%</span>
      <span class="row">${people.map((m) => `${avatar(m.name)}<span class="small">${esc(m.name)}</span>`).join(" ") || `<span class="faint small">설정에서 이 역할 담당을 정해 주세요</span>`}</span>
      ${role.desc ? `<span class="muted small" style="flex-basis:100%">${esc(role.desc)}</span>` : ""}
    </div>
    <div class="role-layout" style="${rc(roleId)}">
      <section class="card"><div class="card-h"><h3>${esc(role.label)} 체크리스트</h3><button class="btn sm right" data-act="add-item" data-role="${esc(roleId)}">+ 추가</button></div><div id="role-cl"></div></section>
      <section class="card">
        <div class="subtabs">${tools.map((t) => `<a href="#/role/${roleId}/${t}" class="${t === tool ? "on" : ""}">${esc(TOOLS[t].label)}</a>`).join("")}</div>
        <div id="tool">${tools.length ? "" : `<div class="empty">project.json roles[].tools에 도구를 넣어 주세요</div>`}</div>
      </section>
    </div>`;
  if (S.checklist) renderChecklistInto($("#role-cl"), roleId);
  if (tool) {
    const box = $("#tool");
    Promise.resolve(TOOLS[tool].render(box, role)).catch((e) => { box.innerHTML = `<div class="banner bad">${esc(e.message)}</div>`; });
  }
}

// ---- 기획: 기획안
TOOLS["plan.doc"] = {
  label: "기획안",
  async render(box) {
    const plan = S.spec.plan || {};
    const docs = await api("/api/docs");
    const cur = LS.get("doc", docs.includes("docs/plan.md") ? "docs/plan.md" : docs[0]);
    const feats = plan.features || [];
    const items = S.checklist?.items || [];
    box.innerHTML = `${feats.length ? `<h3 style="margin-bottom:8px">기능 (우선순위)</h3><table class="tbl" style="margin-bottom:16px"><tr><th>우선</th><th>기능</th><th>연결된 할 일</th></tr>
      ${feats.map((f) => {
        const linked = items.filter((i) => (i.feature || "") === f.id);
        const done = linked.filter((i) => i.status === "done").length;
        return `<tr><td><span class="pill ${f.priority === "must" ? "done" : f.priority === "should" ? "partial" : "todo"}">${esc({ must: "필수", should: "있으면 좋음", could: "여유 되면" }[f.priority] || f.priority)}</span></td>
          <td><b>${esc(f.name)}</b><div class="muted small">${esc(f.desc || "")}</div></td><td class="small">${linked.length ? `${done}/${linked.length} 완료` : "-"}</td></tr>`;
      }).join("")}</table>` : ""}
      <div class="split"><div class="list">${docs.map((d) => `<a href="javascript:void 0" class="${d === cur ? "on" : ""}" data-doc="${esc(d)}">${esc(d.replace("docs/", ""))}</a>`).join("")}</div>
      <div id="doc-view"></div></div>`;
    const show = async (p) => { LS.set("doc", p); $$("[data-doc]", box).forEach((a) => a.classList.toggle("on", a.dataset.doc === p));
      const d = await guard(() => api("/api/doc?path=" + encodeURIComponent(p))); $("#doc-view", box).innerHTML = d ? md(d.text) : ""; };
    $$("[data-doc]", box).forEach((a) => (a.onclick = () => show(a.dataset.doc)));
    if (cur) show(cur);
  },
};

// ---- 기획: 결정 기록
TOOLS["plan.decisions"] = {
  label: "결정 기록",
  async render(box) {
    const rows = await api("/api/decisions");
    box.innerHTML = `<div class="col" style="margin-bottom:14px">
        <input id="d-title" placeholder="무엇을 정했나요? (예: 로그인은 빼고 닉네임만 받는다)">
        <div class="row"><input id="d-body" style="flex:1" placeholder="자세히 (선택)"><input id="d-reason" style="flex:1" placeholder="이유 (발표 때 '왜?'의 답)"></div>
        <div class="row"><button class="btn primary" id="d-add">기록</button><span class="faint small">팀원 모두에게 바로 보여요</span>
          <button class="btn right" id="d-export">docs/decisions.md로 내보내기</button></div></div>
      ${rows.length ? `<table class="tbl"><tr><th>언제</th><th>결정</th><th>이유</th><th>누가</th><th></th></tr>${rows.map((r) => `<tr><td class="small faint">${fmtDay(r.at)} ${fmtTime(r.at)}</td>
        <td><b>${esc(r.title)}</b><div class="muted small">${esc(r.body)}</div></td><td class="small">${esc(r.reason)}</td><td class="small">${esc(r.member || "")}</td>
        <td><button class="btn sm ghost danger" data-del="${r.decision_id}">×</button></td></tr>`).join("")}</table>` : `<div class="empty">아직 기록이 없어요. 정한 것은 바로 적어 두면 발표·회고 때 근거가 돼요</div>`}`;
    $("#d-add", box).onclick = async () => {
      const ok = await guard(() => api("/api/decisions", { method: "POST", body: { title: $("#d-title", box).value, body: $("#d-body", box).value, reason: $("#d-reason", box).value } }), "기록했어요");
      if (ok) this.render(box);
    };
    $("#d-export", box).onclick = () => guard(() => api("/api/decisions/export", { method: "POST" }), "docs/decisions.md에 저장했어요 (깃허브 탭에서 기록·업로드)");
    $$("[data-del]", box).forEach((b) => (b.onclick = async () => { if (confirm("이 결정 기록을 지울까요?") && await guard(() => api("/api/decisions/delete", { method: "POST", body: { decision_id: b.dataset.del } }))) this.render(box); }));
  },
};

// ---- 기획: 시연 준비
TOOLS["plan.demo"] = {
  label: "시연 준비",
  timer: null,
  async render(box) {
    const demo = S.spec.demo || {};
    const steps = demo.steps || [];
    const checked = (await api("/api/kv/demo.checked")).value || {};
    const mins = LS.get("demo.min", demo.minutes || 5);
    box.innerHTML = `<div class="grid" style="grid-template-columns:1fr 1fr">
      <div><h3 style="margin-bottom:8px">시연 순서</h3>
        ${steps.length ? `<div class="steps">${steps.map((s, i) => `<label><input type="checkbox" data-s="${i}" ${checked[i] ? "checked" : ""}> <span><b>${i + 1}.</b> ${esc(s)}</span></label>`).join("")}</div>
          <p class="faint small">체크는 팀 전체가 같이 봐요. 리허설 때마다 '초기화'하세요.</p><button class="btn sm" id="demo-reset">초기화</button>`
          : `<div class="empty">project.json demo.steps에 시연 순서를 넣어 주세요</div>`}
        ${demo.backup ? `<h4 style="margin-top:14px">시연이 망가지면</h4><p class="small">${esc(demo.backup)}</p>` : ""}
      </div>
      <div class="card" style="text-align:center"><h3>발표 타이머</h3><div class="timer" id="tm">${String(mins).padStart(2, "0")}:00</div>
        <div class="row" style="justify-content:center"><input type="number" id="tm-min" min="1" max="30" value="${mins}" style="width:70px"> 분
          <button class="btn primary" id="tm-go">시작</button><button class="btn" id="tm-reset">처음으로</button></div></div></div>`;
    $$("[data-s]", box).forEach((c) => (c.onchange = async () => {
      checked[c.dataset.s] = c.checked;
      await guard(() => api("/api/kv/demo.checked", { method: "POST", body: { value: checked } }));
    }));
    const rb = $("#demo-reset", box);
    if (rb) rb.onclick = async () => { await guard(() => api("/api/kv/demo.checked", { method: "POST", body: { value: {}, log: "시연 체크 초기화" } })); this.render(box); };
    let left = mins * 60, running = false;
    const draw = () => { const a = Math.abs(left); $("#tm", box).textContent = `${left < 0 ? "-" : ""}${String(Math.floor(a / 60)).padStart(2, "0")}:${String(a % 60).padStart(2, "0")}`; $("#tm", box).classList.toggle("over", left < 0); };
    clearInterval(this.timer);
    $("#tm-go", box).onclick = (e) => {
      running = !running; e.target.textContent = running ? "멈춤" : "계속";
      clearInterval(this.timer);
      if (running) this.timer = setInterval(() => { if (!document.body.contains(box)) return clearInterval(this.timer); left--; draw(); }, 1000);
    };
    $("#tm-reset", box).onclick = () => { clearInterval(this.timer); running = false; left = (+$("#tm-min", box).value || 5) * 60; LS.set("demo.min", +$("#tm-min", box).value); $("#tm-go", box).textContent = "시작"; draw(); };
  },
};

// ---- 디자인: 토큰
TOOLS["design.tokens"] = {
  label: "디자인 토큰",
  async render(box) {
    const t = await api("/api/design/tokens");
    if (!t.file) { box.innerHTML = `<div class="empty">project.json design.tokens_file이 비어 있어요</div>`; return; }
    const isColor = (v) => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v.trim());
    box.innerHTML = `<p class="muted small">파일: <code>${esc(t.file)}</code> — 여기서 바꾸면 화면 코드가 이 값을 바로 써요. 저장 후 깃허브 탭에서 기록·업로드하세요.</p>
      ${t.missing ? `<div class="banner warn">파일이 아직 없어요. 저장하면 만들어져요.</div>` : ""}
      <div id="tok">${t.tokens.map((k) => `<div class="token-row"><span><code>${esc(k.name)}</code>${k.note ? `<div class="faint small">${esc(k.note)}</div>` : ""}</span>
        ${isColor(k.value) ? `<input type="color" value="${esc(k.value.length === 4 ? "#" + [...k.value.slice(1)].map((c) => c + c).join("") : k.value)}" data-pick="${esc(k.name)}">` : `<span></span>`}
        <input data-tok="${esc(k.name)}" value="${esc(k.value)}"></div>`).join("")}</div>
      <div class="row" style="margin-top:10px"><input id="tok-new-name" placeholder="--새-토큰" style="width:200px"><input id="tok-new-val" placeholder="값"><button class="btn sm" id="tok-add">추가</button>
        <button class="btn primary right" id="tok-save">저장</button></div>
      <h4 style="margin-top:16px">미리보기</h4><div class="row" id="tok-prev" style="margin-top:6px"></div>
      <h4 style="margin-top:16px">토큰 밖 색 점검 <span class="faint small">(캔바 '브랜드 통제'처럼 화면 코드에 토큰에 없는 #색이 있는지)</span></h4><div id="tok-lint" class="small"></div>`;
    api("/api/design/lint").then((l) => { $("#tok-lint", box).innerHTML = l.count ? `<span class="warn-t">${l.count}곳</span> ${l.violations.slice(0, 12).map((v) => `<div class="mono">${esc(v.file)}:${v.line} <span class="swatch" style="display:inline-block;width:12px;height:12px;vertical-align:middle;background:${esc(v.color)}"></span> ${esc(v.color)}</div>`).join("")}` : `<span class="ok-t">✔ 모두 토큰 색만 써요</span>`; }).catch(() => {});
    const prev = () => { $("#tok-prev", box).innerHTML = $$("[data-tok]", box).filter((i) => isColor(i.value)).map((i) => `<span class="col" style="align-items:center;gap:2px"><span class="swatch" style="background:${esc(i.value)}"></span><span class="faint small">${esc(i.dataset.tok.replace(/^--/, ""))}</span></span>`).join(""); };
    $$("[data-pick]", box).forEach((p) => (p.oninput = () => { $(`[data-tok="${p.dataset.pick}"]`, box).value = p.value; prev(); }));
    $$("[data-tok]", box).forEach((i) => (i.oninput = prev));
    $("#tok-add", box).onclick = () => {
      const n = $("#tok-new-name", box).value.trim(), v = $("#tok-new-val", box).value.trim();
      if (!n || !v) return;
      $("#tok", box).insertAdjacentHTML("beforeend", `<div class="token-row"><code>${esc(n)}</code><span></span><input data-tok="${esc(n)}" value="${esc(v)}"></div>`);
    };
    $("#tok-save", box).onclick = async () => {
      const values = Object.fromEntries($$("[data-tok]", box).map((i) => [i.dataset.tok, i.value.trim()]));
      if (await guard(() => api("/api/design/tokens", { method: "POST", body: { values } }), "저장했어요")) this.render(box);
    };
    prev();
  },
};

// ---- 디자인: 화면 목록 (상태·피그마 링크·메모 → design/screens/<화면>.json)
const SCREEN_STATUS = { todo: "아직", design: "시안 중", build: "만드는 중", review: "검토 요청", done: "완료" };
const figmaEmbed = (url) => `https://www.figma.com/embed?embed_host=share&url=${encodeURIComponent(url)}`; // 형식: Figma 공식 문서 기준으로 확인 필요
TOOLS["design.screens"] = {
  label: "화면 목록",
  async render(box) {
    const [screens, fb, sp] = await Promise.all([api("/api/design/screens"), api("/api/design/feedback?status=open"), api("/api/spec").catch(() => null)]);
    const fname = Object.fromEntries((sp?.features?.features || []).map((f) => [f.id, f.name]));
    const inIa = screens.filter((s) => s.ia !== false), outIa = screens.filter((s) => s.ia === false);
    const tabOrder = (sp?.ia?.tabs || []).map((t) => t.name);
    const groups = [];
    for (const s of inIa) { const k = s.tab || ""; let g = groups.find((x) => x.tab === k); if (!g) groups.push((g = { tab: k, list: [] })); g.list.push(s); }
    groups.sort((a, b) => (tabOrder.indexOf(a.tab) + 1 || 99) - (tabOrder.indexOf(b.tab) + 1 || 99));
    const emptyTabs = sp?.check?.tabs_without_screen || [];
    const head = `<tr><th>화면</th><th>담당 · 상태</th><th>시안 (Figma 링크)</th><th>메모 (AI에게 전할 말)</th><th></th></tr>`;
    box.innerHTML = screens.length ? `<div class="banner info small" style="margin-bottom:10px"><span>화면 목록은 <b>기획 탭 IA</b>를 따라가요. 화면 추가·이름·순서·탭은 IA에서 바꾸고 'IA 저장'을 누르면 여기와 미리보기·체크리스트가 같이 바뀌어요.
        <a href="#/role/plan/plan.ia">IA 열기</a> · 시안·메모 저장 위치: <code>design/screens/&lt;화면&gt;.json</code></span></div>
      ${emptyTabs.length ? `<div class="banner warn small">화면이 없는 탭: <b>${emptyTabs.map(esc).join(", ")}</b> — 기획 IA의 메뉴 구조에 화면 줄이 필요해요</div>` : ""}
      <table class="tbl">${head}${groups.map((g) => `${g.tab ? `<tr><td colspan="5" style="background:var(--panel-2,transparent);font-weight:700;padding-top:14px">${esc(g.tab)} <span class="faint small">${g.list.length}개</span></td></tr>` : ""}${g.list.map((s) => row(s)).join("")}`).join("")}</table>
      ${outIa.length ? `<details style="margin-top:14px"><summary class="small muted">IA에서 빠진 화면 ${outIa.length}개 — 탭바·체크리스트에서 빠졌고, 화면 파일·시안 기록은 남아 있어요 (지우려면 코드에서 직접)</summary>
        <table class="tbl" style="opacity:.6">${head}${outIa.map((s) => row(s)).join("")}</table></details>` : ""}`
      : `<div class="empty">아직 화면이 없어요. 기획 탭 IA에서 메뉴 구조에 화면을 넣고 저장하세요</div>`;
    function row(s) {
        const n = fb.filter((f) => f.screen === s.id).length;
        return `<tr data-sc="${esc(s.id)}"><td><b>${esc(s.name)}</b> <code class="faint">${esc(s.code || s.route || "")}</code>${s.path && s.path !== s.name ? `<div class="faint small">${esc(s.tab || "")} › ${esc(s.path)}</div>` : ""}<div class="muted small">${esc(s.desc || "")}</div>
          ${(s.features || []).length ? `<div class="small" style="margin-top:2px">${s.features.map((f) => `<span class="chip" title="${esc(fname[f] || "기능정의서에 없음")}">${esc(f)} ${esc(fname[f] || "?")}</span>`).join(" ")}</div>` : ""}
          ${(s.apis || []).length ? `<div class="small">${s.apis.map((a) => `<code>${esc(a)}</code>`).join(" ")}</div>` : ""}
          ${n ? `<span class="pill partial">피드백 ${n}</span>` : ""}${s.updated_by ? `<div class="faint small">${esc(s.updated_by)} · ${fmtTime(s.updated_at)}</div>` : ""}</td>
        <td class="col" style="gap:4px"><select data-k="owner"><option value="">담당 없음</option>${S.members.map((m) => `<option ${s.owner === m.name ? "selected" : ""}>${esc(m.name)}</option>`).join("")}</select>
          <select data-k="status">${Object.entries(SCREEN_STATUS).map(([k, v]) => `<option value="${k}" ${s.status === k ? "selected" : ""}>${v}</option>`).join("")}</select></td>
        <td><input data-k="figma" value="${esc(s.figma)}" placeholder="https://www.figma.com/..." style="width:100%">
          ${s.figma ? `<div class="row small" style="margin-top:4px"><a href="${esc(s.figma)}" target="_blank" rel="noopener">열기</a><a href="javascript:void 0" data-embed="${esc(s.figma)}">여기서 보기</a></div>` : ""}</td>
        <td><textarea data-k="notes" rows="2" placeholder="예: 버튼은 하단 고정, 카드 2열">${esc(s.notes)}</textarea></td>
        <td class="col"><button class="btn sm primary" data-save>저장</button><button class="btn sm" data-prev="${esc(s.route || "/")}">미리보기</button>${s.code_file && typeof vsLink === "function" ? vsLink(s.code_file, "코드 열기") : ""}</td></tr>`;
    }
    $$("[data-sc]", box).forEach((tr) => {
      const save = async () => {
        const body = { id: tr.dataset.sc, status: $('[data-k="status"]', tr).value, owner: $('[data-k="owner"]', tr).value, figma: $('[data-k="figma"]', tr).value.trim(), notes: $('[data-k="notes"]', tr).value };
        if (await guard(() => api("/api/design/screens", { method: "POST", body }), "저장했어요 (깃허브에서 기록·업로드)")) this.render(box);
      };
      $("[data-save]", tr).onclick = save;
      $('[data-k="status"]', tr).onchange = save;
      $('[data-k="owner"]', tr).onchange = save;
    });
    $$("[data-embed]", box).forEach((a) => (a.onclick = () => showFigma(a.dataset.embed)));
    $$("[data-prev]", box).forEach((b) => (b.onclick = () => {
      const kind = hasApp() ? "app" : "frontend";
      const base = reachable((S.spec.urls || {})[kind] || "");
      if (!base) return toast("project.json urls에 화면 주소가 없어요", true);
      modal(`<div class="row"><h3>${esc(b.dataset.prev)}</h3><a class="right" href="${esc(joinUrl(base, b.dataset.prev))}" target="_blank" rel="noopener">새 창</a></div>
        <div class="preview-wrap"><div class="device ${kind === "app" ? "phone" : ""}" style="width:${kind === "app" ? 390 : 900}px;height:640px"><iframe src="${esc(joinUrl(base, b.dataset.prev))}"></iframe></div></div>`, { wide: true });
    }));
  },
};
const hasApp = () => (S.spec.roles || []).some((r) => (r.tools || []).includes("app.preview"));
function showFigma(url) {
  modal(`<div class="row"><h3>Figma</h3><a class="right" href="${esc(url)}" target="_blank" rel="noopener">Figma에서 열기</a></div>
    <iframe src="${esc(figmaEmbed(url))}" style="width:100%;height:70vh;border:1px solid var(--line);border-radius:10px" allowfullscreen></iframe>
    <p class="faint small">안 보이면 Figma 공유 설정을 '링크가 있는 사람: 보기 가능'으로 바꿔 주세요.</p>`, { wide: true });
}

// ---- 디자인: 피그마·프로토타입 링크 (design/links/*.json)
TOOLS["design.figma"] = {
  label: "피그마·링크",
  async render(box) {
    const ls = await api("/api/design/links");
    const K = { prototype: "프로토타입", file: "디자인 파일", board: "FigJam·보드", ref: "참고 자료" };
    box.innerHTML = `<p class="muted small">팀 전체가 보는 시안 링크예요. 링크만 저장해서 용량을 거의 안 써요. 화면별 링크는 '화면 목록'에서 넣어요.</p>
      <div class="row" style="margin-bottom:12px"><select id="l-kind">${Object.entries(K).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select>
        <input id="l-name" placeholder="이름 (예: 메인 플로우 프로토타입)" style="width:240px"><input id="l-url" placeholder="https://www.figma.com/..." style="flex:1">
        <button class="btn primary" id="l-add">추가</button></div>
      ${ls.length ? `<table class="tbl"><tr><th>종류</th><th>이름</th><th>올린 사람</th><th></th></tr>${ls.map((l) => `<tr><td><span class="chip">${esc(K[l.kind] || l.kind)}</span></td>
        <td><b>${esc(l.name)}</b><div class="faint small mono">${esc(l.url).slice(0, 70)}</div></td><td class="small">${esc(l.by || "")}</td>
        <td class="row"><button class="btn sm primary" data-show="${esc(l.url)}">여기서 보기</button><a class="btn sm" href="${esc(l.url)}" target="_blank" rel="noopener">새 창</a>
        <button class="btn sm ghost danger" data-del="${esc(l.file)}">×</button></td></tr>`).join("")}</table>`
        : `<div class="empty">아직 링크가 없어요. 피그마에서 '공유 → 링크 복사' 한 주소를 넣어요</div>`}`;
    $("#l-add", box).onclick = async () => {
      const body = { kind: $("#l-kind", box).value, name: $("#l-name", box).value.trim(), url: $("#l-url", box).value.trim() };
      if (await guard(() => api("/api/design/links", { method: "POST", body }), "추가했어요")) this.render(box);
    };
    $$("[data-show]", box).forEach((b) => (b.onclick = () => showFigma(b.dataset.show)));
    $$("[data-del]", box).forEach((b) => (b.onclick = async () => { if (confirm("이 링크를 지울까요?") && await guard(() => api("/api/design/links/delete", { method: "POST", body: { file: b.dataset.del } }))) this.render(box); }));
  },
};

// ---- 디자인: 버튼·이미지 (파일: <화면폴더>/assets/ui/<화면>/, 설명: design/assets/)
TOOLS["design.assets"] = {
  label: "버튼·이미지",
  async render(box) {
    const [list, screens] = await Promise.all([api("/api/design/assets"), api("/api/design/screens")]);
    const STATES = { default: "기본", hover: "마우스 올림", pressed: "눌림", disabled: "비활성", icon: "아이콘", bg: "배경·일러스트", shot: "화면 캡처" };
    const total = list.reduce((s, a) => s + (a.size || 0), 0);
    box.innerHTML = `<p class="muted small">버튼·아이콘 PNG/SVG를 화면별로 올려요. 파일당 2MB까지. 저장소에 파일로 들어가서 AI가 화면 코드에 바로 써요. 지금 ${list.length}개 · ${total < 1024 ? total + "B" : (total / 1024).toFixed(0) + "KB"}</p>
      <div class="card" style="margin-bottom:12px;background:var(--panel-2)" id="drop">
        <div class="row"><select id="a-screen">${screens.map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join("")}</select>
          <input id="a-name" placeholder="파일 이름 (예: start-button)" style="width:200px"><input id="a-label" placeholder="무엇인지 (예: 시작하기 버튼)" style="flex:1">
          <select id="a-state">${Object.entries(STATES).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></div>
        <div class="row" style="margin-top:8px"><input type="file" id="a-file" accept=".png,.jpg,.jpeg,.webp,.svg,.gif" multiple>
          <span class="faint small">여러 개를 고르면 파일 이름을 그대로 써요 · 여기에 끌어다 놓아도 돼요</span><button class="btn primary right" id="a-up">올리기</button></div></div>
      ${list.length ? `<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(170px,1fr))">${list.map((a) => `<div class="card" style="padding:10px">
          <div style="height:110px;display:grid;place-items:center;background:repeating-conic-gradient(var(--panel-2) 0 25%,transparent 0 50%) 0/16px 16px;border-radius:8px">
            ${a.missing ? `<span class="bad-t small">파일 없음</span>` : `<img src="/api/design/asset-file?path=${encodeURIComponent(a.file)}" style="max-width:100%;max-height:100px">`}</div>
          <b class="small">${esc(a.label)}</b><div class="faint small mono" title="${esc(a.file)}">${esc(a.screen)}/${esc(a.file.split("/").pop())}</div>
          <div class="row small" style="margin-top:4px"><span class="chip">${esc(STATES[a.state] || a.state)}</span><span class="faint">${a.size == null ? "" : a.size < 1024 ? a.size + "B" : (a.size / 1024).toFixed(0) + "KB"}</span>
            ${a.used ? `<span class="chip" title="화면 코드에서 이 파일 이름을 찾았어요">코드에서 씀</span>` : `<span class="chip warn-t" title="화면 코드에 아직 안 들어갔어요 (통합 명령에 포함)">미사용</span>`}
            <button class="btn sm ghost danger right" data-del="${esc(a.meta)}">×</button></div>
          <button class="btn sm" style="margin-top:6px;width:100%" data-comp="${esc(a.meta)}" title="이 이미지를 참고해 코드 컴포넌트로 만드는 AI 명령">→ 컴포넌트로</button></div>`).join("")}</div>` : `<div class="empty">아직 이미지가 없어요</div>`}`;
    const upload = async (fileList) => {
      const filesArr = [...fileList];
      if (!filesArr.length) return toast("파일을 골라 주세요", true);
      for (const f of filesArr) {
        const ext = f.name.split(".").pop().toLowerCase();
        const base = (filesArr.length === 1 && $("#a-name", box).value.trim()) || f.name.replace(/\.[^.]+$/, "");
        const name = base.toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "") || "image";
        if (f.size > 2 * 1024 * 1024) { toast(`${f.name}: 2MB가 넘어요`, true); continue; }
        const data = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(f); });
        await guard(() => api("/api/design/assets", { method: "POST", body: { screen: $("#a-screen", box).value, name, ext, data,
          label: (filesArr.length === 1 && $("#a-label", box).value.trim()) || name, state: $("#a-state", box).value } }), `${name}.${ext} 올렸어요`);
      }
      this.render(box);
    };
    $("#a-up", box).onclick = () => upload($("#a-file", box).files);
    const drop = $("#drop", box);
    drop.ondragover = (e) => { e.preventDefault(); drop.style.outline = "2px dashed var(--accent)"; };
    drop.ondragleave = () => (drop.style.outline = "");
    drop.ondrop = (e) => { e.preventDefault(); drop.style.outline = ""; upload(e.dataTransfer.files); };
    $$("[data-del]", box).forEach((b) => (b.onclick = async () => { if (confirm("이 이미지를 지울까요?") && await guard(() => api("/api/design/assets/delete", { method: "POST", body: { meta: b.dataset.del } }))) this.render(box); }));
    $$("[data-comp]", box).forEach((b) => (b.onclick = () => assetToComponent(list.find((a) => a.meta === b.dataset.comp))));
  },
};

// ---- 디자인·프론트: 화면 문구 (카페24 '콘텐츠 편집'처럼 코드 없이 글만 바꾸기 → <화면폴더>/copy/<화면>.json)
TOOLS["design.copy"] = {
  label: "화면 문구",
  async render(box) {
    const all = await api("/api/design/copy");
    if (!all.length) { box.innerHTML = `<div class="empty">project.json screens가 비어 있어요</div>`; return; }
    let cur = LS.get("copy.screen", all[0].screen);
    if (!all.find((c) => c.screen === cur)) cur = all[0].screen;
    const c = all.find((x) => x.screen === cur);
    const row = (k, v) => `<tr><td><input data-key value="${esc(k)}" style="width:100%" placeholder="title"></td><td><textarea data-val rows="1" style="width:100%">${esc(v)}</textarea></td>
      <td><button class="btn sm ghost danger" data-rm>×</button></td></tr>`;
    box.innerHTML = `<div class="row" style="margin-bottom:10px">${all.map((x) => `<button class="btn sm ${x.screen === cur ? "primary" : ""}" data-scr="${esc(x.screen)}">${esc(x.name)} <span class="faint">${Object.keys(x.texts).length}</span></button>`).join("")}</div>
      <p class="muted small">파일 <code>${esc(c.file)}</code> — 화면 코드는 키로 글을 불러요. 글만 바꿀 땐 AI 없이 여기서 바꾸고 기록하면 끝나요.</p>
      <table class="tbl"><tr><th style="width:28%">키</th><th>문구</th><th></th></tr><tbody id="cp">${Object.entries(c.texts).map(([k, v]) => row(k, v)).join("") || row("", "")}</tbody></table>
      <div class="row" style="margin-top:8px"><button class="btn sm" id="cp-add">+ 문구</button><button class="btn primary right" id="cp-save">저장</button></div>`;
    $$("[data-scr]", box).forEach((b) => (b.onclick = () => { LS.set("copy.screen", b.dataset.scr); this.render(box); }));
    const bind = () => $$("[data-rm]", box).forEach((b) => (b.onclick = () => b.closest("tr").remove()));
    bind();
    $("#cp-add", box).onclick = () => { $("#cp", box).insertAdjacentHTML("beforeend", row("", "")); bind(); };
    $("#cp-save", box).onclick = async () => {
      const texts = {};
      $$("#cp tr", box).forEach((tr) => { const k = $("[data-key]", tr).value.trim(); if (k) texts[k] = $("[data-val]", tr).value; });
      if (await guard(() => api("/api/design/copy", { method: "POST", body: { screen: cur, texts } }), "저장했어요")) this.render(box);
    };
  },
};

// ---- 디자인·프론트: 화면 피드백 (미리보기 위 핀 → design/feedback/*.json)
/** 피드백 하나 크게 보기: 캡처 + 개별 AI 명령 + 처리 */
async function feedbackDetail(f, title, after) {
  const r = await guard(() => api("/api/design/feedback/prompt", { method: "POST", body: { ids: [f.id] } }));
  if (!r) return;
  const img = f.image ? `/api/design/feedback-image?path=${encodeURIComponent(f.image)}` : "";
  const open = (f.status || "open") === "open";
  const m = modal(`<div class="row"><h2 style="margin:0">${esc(title)}</h2><span class="pill ${open ? "todo" : "done"}">${open ? "열림" : f.status === "wontfix" ? "안 함" : "처리됨"}</span>
      <button class="btn primary right" id="fd-copy">AI 명령 복사</button>${typeof aiButtonsHTML === "function" ? aiButtonsHTML() : ""}</div>
    <p style="margin:8px 0 4px"><b>${esc(f.text)}</b></p>
    <p class="faint small" style="margin:0 0 10px">${esc(f.by || "")} · ${fmtDay(f.at)} ${fmtTime(f.at)} · ${esc(f.device || "")}${f.element?.selector ? ` · <span class="mono">${esc(f.element.selector)}</span>` : ""}</p>
    <div class="grid" style="grid-template-columns:${img ? "minmax(0,300px) minmax(0,1fr)" : "1fr"};gap:14px;align-items:start">
      ${img ? `<a href="${img}" target="_blank" rel="noopener" title="원본 크기로 열기"><img src="${img}" style="display:block;width:100%;height:auto;max-height:62vh;object-fit:contain;border:1px solid var(--line);border-radius:8px"></a>` : ""}
      <pre class="term" style="margin:0;max-height:62vh;white-space:pre-wrap">${esc(r.prompt)}</pre></div>
    <div class="row" style="margin-top:12px"><span class="faint small">기록: design/feedback/${esc(f.id)}.json</span>
      ${open ? `<button class="btn primary right" data-fd="done">처리</button><button class="btn ghost" data-fd="wontfix">안 함</button>` : `<button class="btn right" data-fd="open">다시 열기</button>`}</div>`, { wide: true });
  $("#fd-copy", m).onclick = () => copy(r.prompt, "이 피드백의 AI 명령을 복사했어요");
  m._prompt = r.prompt; m._title = `피드백: ${f.text.slice(0, 30)}`;
  $$("[data-fd]", m).forEach((b) => (b.onclick = async () => {
    if (await guard(() => api("/api/design/feedback/status", { method: "POST", body: { id: f.id, status: b.dataset.fd } }))) { m.remove(); after?.(); }
  }));
}

TOOLS["design.feedback"] = {
  label: "화면 피드백",
  async render(box) {
    const all = await api("/api/design/feedback");
    const flt = LS.get("fb.filter", "open");
    const list = all.filter((f) => !flt || (f.status || "open") === flt);
    const sname = (id) => (S.spec.screens || []).find((s) => s.id === id)?.name || id;
    box.innerHTML = `<p class="muted small">상단 <b>미리보기</b> 탭에서 '피드백 그리기'로 화면 위에 그리고 글을 남기면 여기에 모여요. 핀마다 파일로 저장돼서 AI가 읽고 고쳐요 (통합 명령에도 들어감).</p>
      <div class="row" style="margin-bottom:8px"><select id="fb-f"><option value="open" ${flt === "open" ? "selected" : ""}>열린 것</option><option value="done" ${flt === "done" ? "selected" : ""}>처리됨</option><option value="" ${!flt ? "selected" : ""}>전부</option></select>
        <span class="faint small">${list.length}개</span><button class="btn sm right" id="fb-copy" ${list.length ? "" : "disabled"} title="보이는 피드백 전부를 한 명령으로">전부 AI 명령 복사</button></div>
      ${list.length ? `<table class="tbl"><tr><th>화면</th><th>피드백</th><th>위치</th><th>누가</th><th></th></tr>${list.map((f) => `<tr data-fb="${esc(f.id)}" style="cursor:pointer" title="눌러서 크게 보기 · 이 피드백만 AI 명령"><td>${esc(sname(f.screen))}<div class="faint small">${esc(f.device || "")}</div></td>
        <td>${esc(f.text)}${f.element?.selector ? `<div class="faint small mono">${esc(f.element.selector)}${f.element.text ? ` · '${esc(f.element.text)}'` : ""}</div>` : ""}
          ${f.image ? `<img src="/api/design/feedback-image?path=${encodeURIComponent(f.image)}" style="display:block;max-height:70px;margin-top:4px;border:1px solid var(--line);border-radius:6px">` : ""}</td>
        <td class="small mono">x ${f.x}% · y ${f.y}%</td><td class="small">${esc(f.by || "")}<div class="faint">${fmtDay(f.at)} ${fmtTime(f.at)}</div></td>
        <td style="white-space:nowrap"><button class="btn sm" data-fbp="${esc(f.id)}">AI 명령</button> ${(f.status || "open") === "open" ? `<button class="btn sm primary" data-st="${esc(f.id)}" data-v="done">처리</button><button class="btn sm ghost" data-st="${esc(f.id)}" data-v="wontfix">안 함</button>`
          : `<button class="btn sm" data-st="${esc(f.id)}" data-v="open">다시 열기</button>`}</td></tr>`).join("")}</table>` : `<div class="empty">피드백이 없어요</div>`}`;
    $("#fb-f", box).onchange = (e) => { LS.set("fb.filter", e.target.value); this.render(box); };
    $$("[data-st]", box).forEach((b) => (b.onclick = async (e) => { e.stopPropagation(); if (await guard(() => api("/api/design/feedback/status", { method: "POST", body: { id: b.dataset.st, status: b.dataset.v } }))) this.render(box); }));
    const openFb = (id) => { const f = list.find((x) => x.id === id); if (f) feedbackDetail(f, `${sname(f.screen)} 피드백`, () => this.render(box)); };
    $$("[data-fbp]", box).forEach((b) => (b.onclick = (e) => { e.stopPropagation(); openFb(b.dataset.fbp); }));
    $$("tr[data-fb]", box).forEach((tr) => (tr.onclick = (e) => { if (!e.target.closest("button,select,a")) openFb(tr.dataset.fb); }));
    $("#fb-copy", box).onclick = async () => {
      const r = await guard(() => api("/api/design/feedback/prompt", { method: "POST", body: { ids: list.map((f) => f.id) } }));
      if (r) copy(r.prompt, "AI 수정 명령을 복사했어요");
    };
  },
};

function joinUrl(base, route) {
  if (!route || route === "/") return base;
  if (route.startsWith("#")) return base.replace(/\/?$/, "/") + route;
  return base.replace(/\/$/, "") + (route.startsWith("/") ? route : "/" + route);
}

// ---- 프론트/앱: 미리보기 (기기 크기 · 여러 크기 한 번에 · 피드백 핀)
const DEVICES = { phone: ["휴대폰", 390, 780], tablet: ["태블릿", 820, 1080], desktop: ["데스크톱", 1280, 800], all: ["여러 크기 한 번에", 0, 0] };
function previewTool(kind) {
  return {
    label: kind === "app" ? "앱 미리보기" : "화면 미리보기",
    async render(box) {
      const urls = S.spec.urls || {};
      const base = reachable(urls[kind] || urls.frontend || "");
      const screens = S.spec.screens || [];
      let dev = LS.get("dev." + kind, kind === "app" ? "phone" : "desktop");
      let fbMode = false;
      if (!base) { box.innerHTML = `<div class="empty">project.json urls.${kind}에 주소를 넣어 주세요</div>`; return; }
      box.innerHTML = `<div class="row" style="margin-bottom:10px">
          <select id="pv-route">${screens.map((s) => `<option value="${esc(s.route || "/")}" data-id="${esc(s.id)}">${esc(s.name)} ${esc(s.route || "")}</option>`).join("") || `<option value="/">/</option>`}</select>
          <select id="pv-dev">${Object.entries(DEVICES).map(([k, v]) => `<option value="${k}" ${k === dev ? "selected" : ""}>${v[0]}</option>`).join("")}</select>
          <button class="btn sm" id="pv-reload">새로고침</button><a class="btn sm" id="pv-open" target="_blank" rel="noopener">새 창</a>
          <button class="btn sm" id="pv-fb" title="화면을 눌러 그 자리에 피드백 핀을 꽂아요">피드백 모드</button>
          <span class="faint small right">${esc(base)}</span></div>
        <div class="preview-wrap" id="pv-wrap"></div>
        <p class="faint small">${kind === "app" ? "앱 개발 서버(예: Expo web, PWA)가 켜져 있어야 보여요." : "프론트 개발 서버가 켜져 있어야 보여요."} 핀 위치는 지금 보이는 화면 기준이에요 (스크롤 위치는 저장 안 함).</p>`;
      const frame = (d, scale, url, pins) => {
        const [, w, h] = DEVICES[d];
        return `<div style="display:flex;flex-direction:column;align-items:center;gap:6px">
          <div style="width:${w * scale}px;height:${h * scale}px;position:relative">
            <div class="device ${d === "phone" ? "phone" : ""}" style="width:${w}px;height:${h}px;transform:scale(${scale});transform-origin:0 0;position:absolute;left:0;top:0">
              <iframe src="${esc(url)}"></iframe>
              <div class="pv-layer" data-dev="${d}" style="position:absolute;inset:0;${fbMode ? "cursor:crosshair;background:rgba(59,91,219,.06)" : "pointer-events:none"}">
                ${pins.map((p, i) => `<span title="${esc(p.text)} — ${esc(p.by || "")}" style="position:absolute;left:${p.x}%;top:${p.y}%;transform:translate(-50%,-50%);width:24px;height:24px;border-radius:50%;background:#e8590c;color:#fff;font:700 12px/24px sans-serif;text-align:center;box-shadow:0 2px 6px rgba(0,0,0,.3);pointer-events:auto">${i + 1}</span>`).join("")}
              </div></div></div>
          <span class="faint small">${DEVICES[d][0]} ${w}px</span></div>`;
      };
      const apply = async () => {
        const route = $("#pv-route", box).value;
        const sid = $("#pv-route", box).selectedOptions[0]?.dataset.id || "";
        const u = joinUrl(base, route);
        $("#pv-open", box).href = u;
        const pins = (await api("/api/design/feedback?status=open")).filter((f) => f.screen === sid);
        const wrap = $("#pv-wrap", box);
        wrap.style.gap = "18px"; wrap.style.flexWrap = "wrap"; wrap.style.alignItems = "flex-start";
        if (dev === "all") {
          wrap.innerHTML = ["phone", "tablet", "desktop"].map((d) => frame(d, d === "phone" ? 0.7 : d === "tablet" ? 0.45 : 0.42, u, pins.filter((p) => p.device === d))).join("");
        } else {
          const avail = Math.max(320, wrap.clientWidth - 40);
          const scale = Math.min(1, avail / DEVICES[dev][1]);
          wrap.innerHTML = frame(dev, scale, u, pins.filter((p) => p.device === dev));
        }
        $$(".pv-layer", box).forEach((layer) => (layer.onclick = async (e) => {
          if (!fbMode || e.target !== layer) return;
          const r = layer.getBoundingClientRect();
          const x = ((e.clientX - r.left) / r.width) * 100, y = ((e.clientY - r.top) / r.height) * 100;
          const text = prompt("여기를 어떻게 바꾸면 좋을까요? (예: 버튼을 더 크게, 글씨 진하게)");
          if (!text) return;
          if (await guard(() => api("/api/design/feedback", { method: "POST", body: { screen: sid, route, device: layer.dataset.dev, x, y, text } }), "핀을 꽂았어요")) apply();
        }));
      };
      $("#pv-dev", box).onchange = (e) => { dev = e.target.value; LS.set("dev." + kind, dev); apply(); };
      $("#pv-route", box).onchange = apply;
      $("#pv-reload", box).onclick = apply;
      $("#pv-fb", box).onclick = (e) => { fbMode = !fbMode; e.target.classList.toggle("primary", fbMode); e.target.textContent = fbMode ? "피드백 모드 끄기" : "피드백 모드"; apply(); };
      apply();
    },
  };
}
TOOLS["frontend.preview"] = previewTool("frontend");
TOOLS["app.preview"] = previewTool("app");


// ---- 백엔드: 연결 약속(API 계약)
TOOLS["api.contract"] = {
  label: "연결 약속(API)",
  async render(box) {
    const c = await api("/api/contract");
    const ex = (e) => e === true ? `<span class="ok-t">✔ 있음</span>` : e === false ? `<span class="bad-t">✘ 없음</span>` : `<span class="faint">? 서버 꺼짐</span>`;
    box.innerHTML = `<p class="muted small">화면과 백엔드가 이 모양으로 주고받기로 한 약속이에요 (project.json <code>api</code>). 바꿔야 하면 <b>바꾸기 전에</b> 팀에 먼저 알리고, 아래 '변경 요청 글'을 PR에 붙여요.
      '있음'은 서비스 백엔드(<code>${esc(c.service || "-")}</code>)의 /openapi.json 기준이에요.</p>
      <table class="tbl"><tr><th>API</th><th>만들어짐</th><th>담당</th><th>쓰는 화면</th><th>응답 칸</th><th></th></tr>
      ${c.apis.map((a) => `<tr><td><code><b>${esc(a.method)}</b> ${esc(a.path)}</code><div class="muted small">${esc(a.desc || "")}</div></td><td>${ex(a.exists)}</td>
        <td>${a.role ? roleChip(a.role) : ""}</td><td class="small">${esc(a.screen || "")}</td>
        <td class="small">${(a.fields || []).map((f) => `<div><code>${esc(f[0])}</code> <span class="faint">${esc(f[1])}${f[2] ? "" : "?"}</span></div>`).join("")}</td>
        <td><button class="btn sm" data-req="${esc(a.id)}">변경 요청 글</button></td></tr>`).join("")}</table>`;
    $$("[data-req]", box).forEach((b) => (b.onclick = () => {
      const a = c.apis.find((x) => x.id === b.dataset.req);
      copy(`## 연결 약속 변경 요청: ${a.method} ${a.path}\n\n- 요청한 사람: ${S.me || ""}\n- 지금 모양:\n${(a.fields || []).map((f) => `  - \`${f[0]}\` (${f[1]}${f[2] ? ", 필수" : ""}) ${f[3] || ""}`).join("\n")}\n- 바꾸고 싶은 모양:\n  - \n- 이유:\n- 영향 받는 화면/코드: ${a.screen || ""}\n- 확인할 사람: 프론트 담당, 백엔드 담당\n`, "변경 요청 글을 복사했어요. 팀 채널이나 PR에 붙여 넣어요");
    }));
  },
};

// ---- 백엔드/프론트: API 시험대
TOOLS["api.tester"] = {
  label: "API 시험대",
  async render(box) {
    const c = await api("/api/contract");
    if (!c.apis.length) { box.innerHTML = `<div class="empty">project.json api가 비어 있어요</div>`; return; }
    const sel = LS.get("apitest", c.apis[0].id);
    box.innerHTML = `<div class="row" style="margin-bottom:10px"><select id="at-id">${c.apis.map((a) => `<option value="${esc(a.id)}" ${a.id === sel ? "selected" : ""}>${esc(a.method)} ${esc(a.path)}</option>`).join("")}</select>
        <button class="btn primary" id="at-go">보내기</button><span class="faint small">편집툴 서버가 대신 불러요 → 결과를 약속과 비교</span></div>
      <div class="grid" style="grid-template-columns:1fr 1fr"><label class="f">쿼리·경로 값 (JSON)<textarea id="at-q" rows="4"></textarea></label>
        <label class="f">본문 (JSON, POST일 때)<textarea id="at-b" rows="4"></textarea></label></div>
      <div id="at-out" style="margin-top:12px"></div>`;
    const fill = () => { const a = c.apis.find((x) => x.id === $("#at-id", box).value); LS.set("apitest", a.id);
      $("#at-q", box).value = JSON.stringify(a.query || {}, null, 2); $("#at-b", box).value = a.body ? JSON.stringify(a.body, null, 2) : ""; };
    $("#at-id", box).onchange = fill; fill();
    $("#at-go", box).onclick = async () => {
      let q, b;
      try { q = JSON.parse($("#at-q", box).value || "{}"); b = $("#at-b", box).value.trim() ? JSON.parse($("#at-b", box).value) : null; }
      catch { return toast("JSON 모양이 아니에요", true); }
      $("#at-out", box).innerHTML = `<div class="faint">부르는 중…</div>`;
      const r = await guard(() => api("/api/apitest", { method: "POST", body: { id: $("#at-id", box).value, query: q, body: b } }));
      if (!r) { $("#at-out", box).innerHTML = ""; return; }
      $("#at-out", box).innerHTML = `<div class="row" style="margin-bottom:8px"><span class="pill ${r.ok ? "done" : "bad"}">${r.status || "연결 안 됨"}</span>
          <span class="muted">${r.ms}ms</span>${r.mock ? `<span class="pill mock" title="서버가 X-Mock: 1을 보냈어요. 아직 진짜 데이터가 아니에요">mock</span>` : ""}
          ${r.ok ? `<span class="pill ${r.contract_ok ? "done" : "bad"}">${r.contract_ok ? "약속과 맞음" : "약속과 다름"}</span>` : ""}<code class="faint">${esc(r.url || "")}</code></div>
        ${r.error ? `<div class="banner bad">${esc(r.error)} — 서비스 백엔드가 켜져 있는지 확인해 주세요</div>` : ""}
        ${r.fields.length ? `<table class="tbl" style="margin-bottom:10px"><tr><th>칸</th><th>약속</th><th>결과</th><th>예시 값</th></tr>${r.fields.map((f) => `<tr><td><code>${esc(f.path)}</code></td>
          <td class="small">${esc(f.type)}${f.required ? " · 필수" : ""}</td><td class="${f.ok ? "ok-t" : "bad-t"}">${f.ok ? "✔" : "✘"} ${esc(f.msg)}</td>
          <td class="small mono">${esc(JSON.stringify(f.sample ?? null)).slice(0, 80)}</td></tr>`).join("")}</table>` : ""}
        <pre class="term">${esc(r.json !== null && r.json !== undefined ? JSON.stringify(r.json, null, 2) : r.text || "")}</pre>`;
    };
  },
};

// ---- 데이터/백엔드: DB 보기
TOOLS["db.browser"] = {
  label: "DB 보기",
  async render(box) {
    const ts = await api("/api/db/tables");
    box.innerHTML = `<div class="split"><div><div class="list">${ts.map((t) => `<a href="javascript:void 0" data-t="${esc(t.schema)}.${esc(t.table)}">
        <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis">${t.schema === "public" ? "" : `<span class="faint">${esc(t.schema)}.</span>`}${esc(t.table)}</span>
        ${t.owner_role ? `<span class="rdot" style="${rc(t.owner_role)}"></span>` : ""}<span class="faint small">${t.approx_rows}</span></a>`).join("") || `<div class="faint small">표가 아직 없어요. db/schema/*.sql을 실행해 만들어요</div>`}</div></div>
      <div><div id="db-view" class="faint">왼쪽에서 표를 고르세요</div>
        <h4 style="margin-top:16px">읽기 전용 SQL <span class="faint small">(SELECT/WITH만, 5초 제한, 최대 500행)</span></h4>
        <textarea id="db-sql" rows="3" placeholder="SELECT * FROM 표이름 LIMIT 20"></textarea>
        <div class="row" style="margin-top:6px"><button class="btn" id="db-run">실행</button><span class="faint small" id="db-ms"></span></div>
        <div id="db-sql-out" class="scroll" style="margin-top:8px"></div></div></div>`;
    const grid = (r) => r.rows.length ? `<div class="scroll" style="max-height:420px"><table class="tbl grid-data"><tr>${r.columns.map((c) => `<th>${esc(c)}</th>`).join("")}</tr>
      ${r.rows.map((row) => `<tr>${r.columns.map((c) => `<td title="${esc(row[c])}">${row[c] === null ? '<span class="faint">null</span>' : esc(typeof row[c] === "object" ? JSON.stringify(row[c]) : row[c])}</td>`).join("")}</tr>`).join("")}</table></div>`
      : `<div class="faint">행이 없어요</div>`;
    $$("[data-t]", box).forEach((a) => (a.onclick = async () => {
      $$("[data-t]", box).forEach((x) => x.classList.toggle("on", x === a));
      const [schema, table] = a.dataset.t.split(".");
      const t = ts.find((x) => x.schema === schema && x.table === table);
      const r = await guard(() => api(`/api/db/rows?schema=${encodeURIComponent(schema)}&table=${encodeURIComponent(table)}&limit=100`));
      if (!r) return;
      $("#db-view", box).innerHTML = `<div class="row" style="margin-bottom:6px"><h3>${esc(table)}</h3><span class="faint small">앞 100행 · 칸 ${t.columns.length}개</span></div>
        <div class="checks" style="margin-bottom:8px">${t.columns.map((c) => `<span class="chip"><code>${esc(c.name)}</code> ${esc(c.type)}</span>`).join("")}</div>${grid(r)}`;
      $("#db-sql", box).value ||= `SELECT * FROM ${schema === "public" ? "" : schema + "."}${table} LIMIT 20`;
    }));
    $("#db-run", box).onclick = async () => {
      const r = await guard(() => api("/api/db/sql", { method: "POST", body: { sql: $("#db-sql", box).value } }));
      if (!r) return;
      $("#db-ms", box).textContent = `${r.rows.length}행 · ${r.ms}ms${r.truncated ? " · 500행에서 자름" : ""}`;
      $("#db-sql-out", box).innerHTML = grid(r);
    };
  },
};

// ---- 데이터: 품질
TOOLS["db.quality"] = {
  label: "데이터 품질",
  async render(box) {
    const ts = await api("/api/db/tables");
    box.innerHTML = `<div class="row" style="margin-bottom:10px"><select id="q-t">${ts.map((t) => `<option value="${esc(t.schema)}.${esc(t.table)}">${esc(t.schema)}.${esc(t.table)}</option>`).join("")}</select>
      <button class="btn primary" id="q-go" ${ts.length ? "" : "disabled"}>검사</button><span class="faint small">빈 값 비율 · 서로 다른 값 · 최소/최대 (100만 행이 넘으면 1% 표본)</span></div><div id="q-out"></div>`;
    $("#q-go", box).onclick = async () => {
      const [schema, table] = $("#q-t", box).value.split(".");
      $("#q-out", box).innerHTML = `<div class="faint">검사 중…</div>`;
      const r = await guard(() => api(`/api/db/quality?schema=${encodeURIComponent(schema)}&table=${encodeURIComponent(table)}`));
      if (!r) return;
      $("#q-out", box).innerHTML = `<p class="muted">${r.total.toLocaleString()}행${r.sample ? " (표본)" : ""}</p><table class="tbl"><tr><th>칸</th><th>자료형</th><th>빈 값</th><th>서로 다른 값</th><th>최소</th><th>최대</th></tr>
        ${r.columns.map((c) => `<tr><td><code>${esc(c.column)}</code></td><td class="small faint">${esc(c.type)}</td>
          <td style="width:160px"><div class="row"><div class="bar" style="flex:1;--rc:${c.null_pct > 20 ? "var(--bad)" : c.null_pct > 0 ? "var(--warn)" : "var(--ok)"}"><i style="width:${Math.max(c.null_pct, 2)}%"></i></div><span class="small">${c.null_pct}%</span></div></td>
          <td class="small">${c.distinct}</td><td class="small mono">${esc(c.min ?? "")}</td><td class="small mono">${esc(c.max ?? "")}</td></tr>`).join("")}</table>`;
    };
  },
};

// ---- AI: 프롬프트
TOOLS["ai.prompts"] = {
  label: "프롬프트",
  async render(box) {
    const ps = await api("/api/ai/prompts");
    let cur = LS.get("prompt", ps[0]?.name);
    if (!ps.find((p) => p.name === cur)) cur = ps[0]?.name;
    const ai = S.spec.ai || {};
    box.innerHTML = `<div class="split"><div><div class="list">${ps.map((p) => `<a href="javascript:void 0" data-p="${esc(p.name)}" class="${p.name === cur ? "on" : ""}">${esc(p.name)}</a>`).join("")}</div>
        <div class="row" style="margin-top:8px"><input id="p-new" placeholder="새파일.md" style="width:140px"><button class="btn sm" id="p-add">추가</button></div>
        ${(ai.rules || []).length ? `<h4 style="margin-top:14px">AI 규칙</h4><ul class="small" style="padding-left:18px">${ai.rules.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>` : ""}</div>
      <div id="p-ed"></div></div>`;
    const show = (name) => {
      cur = name; LS.set("prompt", name);
      $$("[data-p]", box).forEach((a) => a.classList.toggle("on", a.dataset.p === name));
      const p = ps.find((x) => x.name === name) || { name, text: "", placeholders: [] };
      $("#p-ed", box).innerHTML = `<div class="row" style="margin-bottom:6px"><code>${esc((ai.prompt_dir || "ai/prompts") + "/" + name)}</code>
          <span class="faint small">자리표시자: ${p.placeholders.map((x) => `<code>{${esc(x)}}</code>`).join(" ") || "없음"}</span></div>
        <textarea id="p-text" rows="18">${esc(p.text)}</textarea>
        <div class="row" style="margin-top:6px"><span class="faint small">서비스 백엔드가 이 파일을 읽어서 AI에 보내요. 저장 후 'AI 시험'에서 바로 확인하세요.</span>
          <button class="btn primary right" id="p-save">저장</button></div>`;
      $("#p-save", box).onclick = async () => { if (await guard(() => api("/api/ai/prompts", { method: "POST", body: { name, text: $("#p-text", box).value } }), "저장했어요")) this.render(box); };
    };
    $$("[data-p]", box).forEach((a) => (a.onclick = () => show(a.dataset.p)));
    $("#p-add", box).onclick = () => {
      let n = $("#p-new", box).value.trim();
      if (!n) return;
      if (!n.endsWith(".md")) n += ".md";
      if (!ps.find((p) => p.name === n)) {
        ps.push({ name: n, text: "", placeholders: [] });
        $(".list", box).insertAdjacentHTML("beforeend", `<a href="javascript:void 0" data-p="${esc(n)}">${esc(n)}</a>`);
        $(`[data-p="${CSS.escape(n)}"]`, box).onclick = () => show(n);
      }
      show(n);
    };
    if (cur) show(cur); else $("#p-ed", box).innerHTML = `<div class="empty">프롬프트 파일이 없어요. 왼쪽에서 추가하세요</div>`;
  },
};

// ---- AI: 시험
TOOLS["ai.playground"] = {
  label: "AI 시험",
  async render(box) {
    const runs = (await api("/api/ai/runs")).filter((r) => r.kind === "try").reverse();
    box.innerHTML = `<p class="muted small">서비스 백엔드의 AI API(<code>${esc((S.spec.ai || {}).endpoint || "-")}</code>)를 진짜로 불러요. 키는 서비스 백엔드 .env에만 있어요.
        <span class="pill mock">mock</span>이 보이면 아직 AI 키 없이 가짜 답을 주는 중이에요.</p>
      <div class="chat" id="chat">${runs.map((r) => `<div class="bubble me">${esc(r.input)}<small>${esc(r.member || "")}</small></div>
        <div class="bubble ai">${esc(r.output)}<small>${r.ms}ms ${r.mock ? "· mock" : ""} ${r.ok === false ? "· 실패" : ""}</small></div>`).join("") || `<div class="faint">아래에 질문을 넣어 보세요</div>`}</div>
      <div class="row" style="margin-top:10px"><input id="ai-in" style="flex:1" placeholder="사용자처럼 말해 보기"><button class="btn primary" id="ai-go">보내기</button></div>`;
    const chat = $("#chat", box); chat.scrollTop = chat.scrollHeight;
    const go = async () => {
      const msg = $("#ai-in", box).value.trim(); if (!msg) return;
      $("#ai-in", box).value = "";
      chat.insertAdjacentHTML("beforeend", `<div class="bubble me">${esc(msg)}</div><div class="bubble ai faint" id="ai-wait">생각하는 중…</div>`);
      chat.scrollTop = chat.scrollHeight;
      const r = await guard(() => api("/api/ai/try", { method: "POST", body: { message: msg } }));
      $("#ai-wait", box)?.remove();
      if (r) chat.insertAdjacentHTML("beforeend", `<div class="bubble ai">${esc(r.answer)}<small>${r.ms}ms ${r.mock ? "· mock" : ""} ${r.ok ? "" : "· 실패 " + esc(r.status)}</small></div>`);
      chat.scrollTop = chat.scrollHeight;
    };
    $("#ai-go", box).onclick = go;
    $("#ai-in", box).onkeydown = (e) => { if (e.key === "Enter" && !e.isComposing) go(); };
  },
};

// ---- AI: 평가
TOOLS["ai.evals"] = {
  label: "AI 평가",
  async render(box) {
    const d = await api("/api/ai/evals");
    let cases = d.cases.length ? d.cases : [{ q: "", expect_any: [], forbid: [] }];
    const row = (c, i) => `<tr><td><input data-c="${i}" data-k="q" value="${esc(c.q)}" style="width:100%"></td>
      <td><input data-c="${i}" data-k="expect_any" value="${esc((c.expect_any || []).join(", "))}" placeholder="이 중 하나라도" style="width:100%"></td>
      <td><input data-c="${i}" data-k="forbid" value="${esc((c.forbid || []).join(", "))}" placeholder="나오면 안 되는 말" style="width:100%"></td>
      <td><button class="btn sm ghost danger" data-rm="${i}">×</button></td></tr>`;
    box.innerHTML = `<p class="muted small">질문마다 '기대하는 말'(하나라도 있으면 통과)과 '금지어'를 적어 두고 한 번에 돌려요. 프롬프트를 바꿀 때마다 돌려서 나빠지지 않았는지 봐요. 파일: <code>${esc((S.spec.ai || {}).eval_file || "ai/evals.json")}</code></p>
      <table class="tbl"><tr><th style="width:44%">질문</th><th>기대하는 말 (쉼표)</th><th>금지어 (쉼표)</th><th></th></tr><tbody id="ev-rows">${cases.map(row).join("")}</tbody></table>
      <div class="row" style="margin-top:8px"><button class="btn sm" id="ev-add">+ 질문</button><button class="btn" id="ev-save">저장</button>
        <button class="btn primary right" id="ev-run">전부 돌리기</button></div>
      <div id="ev-out" style="margin-top:12px"></div>
      ${d.history.length ? `<h4 style="margin-top:14px">지난 결과</h4><table class="tbl"><tr><th>언제</th><th>통과</th><th>평균 시간</th><th></th></tr>${d.history.map((h) => `<tr><td class="small">${esc(h.at)}</td>
        <td><b>${h.passed}</b>/${h.total}</td><td class="small">${h.avg_ms}ms</td><td>${h.mock ? '<span class="pill mock">mock</span>' : ""}</td></tr>`).join("")}</table>` : ""}`;
    const read = () => $$("#ev-rows tr", box).map((tr) => {
      const g = (k) => $(`[data-k="${k}"]`, tr).value;
      const list = (s) => s.split(",").map((x) => x.trim()).filter(Boolean);
      return { q: g("q").trim(), expect_any: list(g("expect_any")), forbid: list(g("forbid")) };
    });
    $("#ev-add", box).onclick = () => { cases = read(); cases.push({ q: "", expect_any: [], forbid: [] }); $("#ev-rows", box).innerHTML = cases.map(row).join(""); bindRm(); };
    const bindRm = () => $$("[data-rm]", box).forEach((b) => (b.onclick = () => { cases = read(); cases.splice(+b.dataset.rm, 1); $("#ev-rows", box).innerHTML = cases.map(row).join(""); bindRm(); }));
    bindRm();
    $("#ev-save", box).onclick = () => guard(() => api("/api/ai/evals", { method: "POST", body: { cases: read() } }), "저장했어요");
    $("#ev-run", box).onclick = async () => {
      await guard(() => api("/api/ai/evals", { method: "POST", body: { cases: read() } }));
      $("#ev-out", box).innerHTML = `<div class="faint">돌리는 중… (질문 수만큼 AI를 불러요)</div>`;
      const r = await guard(() => api("/api/ai/evals/run", { method: "POST" }));
      if (!r) { $("#ev-out", box).innerHTML = ""; return; }
      $("#ev-out", box).innerHTML = `<div class="row" style="margin-bottom:8px"><span class="big" style="font-size:26px">${r.summary.passed}/${r.summary.total}</span><span class="muted">통과 · 평균 ${r.summary.avg_ms}ms</span>
        ${r.summary.mock ? '<span class="pill mock">mock 답으로 채점됨</span>' : ""}</div>
        <table class="tbl"><tr><th></th><th>질문</th><th>답</th><th>시간</th></tr>${r.results.map((x) => `<tr><td class="${x.ok ? "ok-t" : "bad-t"}">${x.ok ? "✔" : "✘"} <span class="small">${esc(x.why)}</span></td>
          <td class="small">${esc(x.q)}</td><td class="small">${esc(x.answer)}</td><td class="small">${x.ms}ms</td></tr>`).join("")}</table>`;
    };
  },
};

// ------------------------------------------------------------------ 깃허브
async function renderGit(main) {
  if (!S.meta.local) {
    main.innerHTML = `<div class="card"><h2>깃허브</h2><p>깃허브 버튼은 <b>내 노트북</b>에서 연 편집툴(<code>http://localhost:${location.port}</code>)에서만 동작해요. 버튼이 그 컴퓨터의 git을 실행하기 때문이에요.</p>
      <p class="muted">내 노트북에서는 평소처럼 VS Code나 터미널로 작업 브랜치 → 커밋 → push → PR 순서로 올려 주세요.</p><div id="pr-list"></div></div>`;
    return renderPRs($("#pr-list"));
  }
  main.innerHTML = `<div class="empty">git 상태 읽는 중…</div>`;
  const st = await guard(() => api("/api/git/status"));
  if (!st) { main.innerHTML = `<div class="banner bad">git 상태를 읽지 못했어요. 이 폴더가 git 저장소인지 확인해 주세요 (README '처음 한 번').</div>`; return; }
  const kinds = ["feat", "fix", "design", "data", "ai", "docs", "chore"];
  const liveFiles = st.files.filter((f) => f.live);
  st.files = st.files.filter((f) => !f.live);
  const snap = S.meta.live ? await api("/api/live/snapshot").catch(() => null) : null;
  main.innerHTML = `<div class="grid g-dash">
    <section class="card c8">
      <div class="card-h"><h2>지금 브랜치: <code>${esc(st.branch)}</code></h2>${st.protected ? '<span class="pill bad">main · 기록 막힘</span>' : ""}
        <span class="muted small">${st.upstream ? `GitHub보다 ${st.ahead}개 앞 · ${st.behind}개 뒤` : "아직 GitHub에 없음"}</span>
        <button class="btn sm right" id="g-fetch">GitHub 확인</button></div>
      ${st.main_behind ? `<div class="banner warn">GitHub main에 새 기록이 ${st.main_behind}개 있어요. <button class="btn sm" id="g-update">최신 main 받기</button></div>` : ""}
      ${st.fetch_error ? `<div class="banner bad">${esc(st.fetch_error)}</div>` : ""}
      ${st.protected ? `<div class="banner info">main에서는 기록하지 않아요. 아래에서 작업 브랜치를 만들거나 고르세요. 브랜치를 만들면 지금 변경은 그 브랜치로 같이 옮겨가요.</div>` : ""}
      <div class="row" style="margin-bottom:12px">
        <select id="g-kind">${kinds.map((k) => `<option>${k}</option>`).join("")}</select>/<input id="g-name" placeholder="chat-api" style="width:160px">
        <button class="btn" id="g-branch">새 브랜치</button>
        <span class="faint">또는</span><select id="g-switch">${st.branches.map((b) => `<option ${b === st.branch ? "selected" : ""}>${esc(b)}</option>`).join("")}</select><button class="btn" id="g-sw">이동</button></div>
      <h3 style="margin-bottom:6px">바뀐 파일 <span class="faint small">${st.files.length}개 · 누르면 바뀐 내용</span></h3>
      ${st.files.length ? `<div class="col" style="gap:2px;max-height:300px;overflow:auto">${st.files.map((f) => `<label class="row" style="gap:6px">
        <input type="checkbox" data-f="${esc(f.path)}" ${f.blocked ? "disabled" : "checked"}><span class="chip">${esc(f.kind)}</span>
        <a href="javascript:void 0" data-diff="${esc(f.path)}" class="mono">${esc(f.path)}</a>${f.blocked ? `<span class="bad-t small">⛔ ${esc(f.blocked)}</span>` : ""}</label>`).join("")}</div>` : `<div class="faint">바뀐 파일이 없어요</div>`}
      <div class="row" style="margin-top:10px;align-items:flex-start"><div class="msg-box"><textarea id="g-msg" rows="1" placeholder="무엇을 했나요? 예: feat: 채팅 API 진짜 AI 연결 (첫 줄 = 제목, 빈 줄 뒤 = 자세히)"></textarea>
          <button class="btn sm" id="g-suggest" ${st.files.length ? "" : "disabled"} title="고른 파일 · 이 브랜치의 체크리스트 항목 · 마지막 커밋 뒤 내 편집툴 작업 이력을 보고 메시지를 채워요 (고쳐서 쓰세요)">✨ 자동 작성</button></div>
        <button class="btn primary" id="g-commit" ${(st.protected && !isLead()) || !st.files.length ? "disabled" : ""}>${st.protected && isLead() ? "main에 기록 (담당)" : "기록(커밋)"}</button>
        <button class="btn" id="g-push" ${st.protected && !isLead() ? "disabled" : ""}>${st.protected && isLead() ? "main 업로드 (담당)" : "업로드(push)"}</button><button class="btn" id="g-pull" ${st.upstream ? "" : "disabled"}>불러오기(pull)</button>
        ${!st.protected ? `<button class="btn primary" id="g-pr" title="업로드 + main으로 PR 만들기를 한 번에 (gh 로그인 필요)">PR 만들기</button>` : ""}</div>
      ${st.protected && isLead() ? `<div class="banner warn small" style="margin-top:8px">GitHub·서버 담당 <b>main 편집</b>: 기록하면 PR 없이 main에 바로 들어가요. 설정·문서·급한 수정에만 쓰고, 기능은 브랜치 → PR로.</div>` : ""}
      ${st.pr_url ? `<p class="small" style="margin-top:8px">gh 로그인이 안 돼 있으면 <a href="${esc(st.pr_url)}" target="_blank" rel="noopener">GitHub에서 PR 열기 →</a></p>` : ""}
      ${S.meta.live ? `<div class="card" style="margin-top:14px;padding:12px"><div class="row"><h3 style="margin:0">실시간 공유 파일</h3>
          <span class="faint small">기획·디자인 입력은 공유 DB가 원본이라 위 기록 목록에서 뺐어요. main에 올릴 때만 스냅샷으로 한 번에 기록해요.</span></div>
        <p class="small" style="margin:6px 0">이 브랜치와 다른 공유 파일 <b>${liveFiles.length}</b>개${snap?.enabled ? ` · GitHub main과 다른 것 <b>${snap.differs.length + snap.missing.length}</b>개` : ""}
          ${liveFiles.length ? `<details style="display:inline"><summary class="small">목록</summary><div class="mono small">${liveFiles.map((f) => esc(f.path)).join("<br>")}</div></details>` : ""}</p>
        <div class="row"><button class="btn" id="g-snap" ${st.protected || !liveFiles.length ? "disabled" : ""} title="공유 파일만 골라 한 번에 기록">공유본 스냅샷 기록</button>
          <span class="faint small">기록 → 업로드 → PR → main 병합. 배포 전에 꼭 한 번</span></div></div>` : ""}
      <h4 style="margin-top:12px">터미널</h4><div class="term" id="g-log"><span class="faint">버튼을 누르면 실행한 git 명령과 결과가 여기에 보여요</span></div>
    </section>
    <section class="card c4"><h3>최근 기록</h3>${st.commits.map((c) => `<div class="small" style="padding:4px 0;border-bottom:1px dashed var(--line)"><code class="faint">${esc(c.hash)}</code> ${esc(c.subject)}
      <div class="faint">${esc(c.author)} · ${esc(c.when)}</div></div>`).join("")}<div id="pr-list" style="margin-top:14px"></div></section></div>`;
  const log = (l) => { if (!l) return; $("#g-log").innerHTML = l.map((x) => `<div class="c">$ ${esc(x.cmd)}</div>${x.out ? `<div class="${x.ok ? "" : "e"}">${esc(x.out)}</div>` : ""}`).join(""); };
  const run = async (path, body, msg) => {
    try { const r = await api(path, { method: "POST", body }); log(r.log); toast(msg); if (r.pr_url) toast("업로드 완료. GitHub에서 PR을 열어 주세요"); setTimeout(() => { renderGit(main); loadGit(); }, 600); }
    catch (e) { toast(e.message, true); log(e.data?.log); }
  };
  $("#g-fetch").onclick = async () => { const r = await guard(() => api("/api/git/status?fetch=true")); if (r) renderGit(main); };
  $("#g-update") && ($("#g-update").onclick = () => run("/api/git/update", {}, "최신 main을 받았어요"));
  $("#g-branch").onclick = () => run("/api/git/branch", { name: `${$("#g-kind").value}/${$("#g-name").value.trim()}` }, "브랜치를 만들었어요");
  $("#g-sw").onclick = () => run("/api/git/switch", { name: $("#g-switch").value }, "브랜치를 옮겼어요");
  const msg = $("#g-msg");
  const fit = () => { msg.style.height = "auto"; msg.style.height = Math.min(msg.scrollHeight, 220) + "px"; };
  msg.oninput = fit;
  msg.onkeydown = (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !$("#g-commit").disabled) $("#g-commit").click(); };
  $("#g-suggest").onclick = async () => {
    const paths = $$("[data-f]:checked").map((c) => c.dataset.f);
    if (!paths.length) return toast("기록할 파일을 먼저 체크해 주세요", true);
    if (msg.value.trim() && !confirm("지금 적은 메시지를 자동 작성으로 바꿀까요?")) return;
    const r = await guard(() => api("/api/git/suggest-message", { method: "POST", body: { paths } }));
    if (!r) return;
    msg.value = r.message; fit(); msg.focus(); msg.setSelectionRange(0, r.subject.length);
    toast(`${r.item ? `체크리스트 '${r.item.title}' · ` : ""}파일 ${r.stats.files}개${r.activity.length ? ` · 작업 이력 ${r.activity.length}건` : ""}으로 썼어요. 읽고 고친 뒤 기록하세요`);
  };
  $("#g-commit").onclick = () => {
    const mainEdit = st.protected && isLead();
    if (mainEdit && !confirm("main에 바로 기록할까요? (PR 없이 들어가요)")) return;
    run("/api/git/commit", { paths: $$("[data-f]:checked").map((c) => c.dataset.f), message: $("#g-msg").value, main_edit: mainEdit }, mainEdit ? "main에 기록했어요" : "기록했어요");
  };
  $("#g-push").onclick = () => {
    const mainEdit = st.protected && isLead();
    if (mainEdit && !confirm("main을 GitHub에 바로 올릴까요? (팀원은 '최신 main 받기'로 받아요)")) return;
    run("/api/git/push", { main_edit: mainEdit }, "업로드했어요");
  };
  $("#g-pr") && ($("#g-pr").onclick = () => prCreateModal(st, () => renderGit(main)));
  $("#g-snap") && ($("#g-snap").onclick = () => run("/api/git/snapshot", {}, "공유본 스냅샷을 기록했어요. 업로드 → PR로 main에 올려 주세요"));
  $("#g-pull").onclick = () => run("/api/git/pull", {}, "불러왔어요");
  $$("[data-diff]").forEach((a) => (a.onclick = async () => {
    const d = await guard(() => api("/api/git/diff?path=" + encodeURIComponent(a.dataset.diff)));
    if (d) modal(`<div class="row"><h3 class="mono">${esc(d.path)}</h3></div><pre class="term" style="max-height:70vh">${esc(d.diff || "(차이 없음)")}</pre>`, { wide: true });
  }));
  renderPRs($("#pr-list"));
}

/** PR 원클릭: 업로드 + gh pr create. 제목·설명만 확인하고 만든다 */
function prCreateModal(st, after) {
  const last = st.commits?.[0]?.subject || st.branch;
  const m = modal(`<h2>PR 만들기 <span class="faint small mono">${esc(st.branch)} → main</span></h2>
    <label class="f">제목<input id="pr-t" value="${esc(last)}"></label>
    <label class="f">설명<textarea id="pr-b" rows="6">## 무엇을 했나요\n- \n\n## 확인\n- [ ] python scripts/check.py 통과\n- [ ] 편집툴 미리보기에서 확인</textarea></label>
    <p class="faint small">업로드(push)도 같이 해요. 병합은 GitHub·서버 담당이 편집툴에서 눌러요.</p>
    <div class="row"><button class="btn primary right" id="pr-ok">PR 만들기</button></div>`);
  $("#pr-ok", m).onclick = async () => {
    const r = await guard(() => api("/api/git/pr", { method: "POST", body: { title: $("#pr-t", m).value, body: $("#pr-b", m).value } }));
    if (!r) return;
    m.remove();
    toast(r.existing ? "이 브랜치의 PR이 이미 있어요" : "PR을 만들었어요");
    if (r.url) modal(`<h2>PR ${r.existing ? "(이미 있음)" : "만들었어요"}</h2><p><a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.url)}</a></p><p class="faint small">병합은 GitHub·서버 담당이 깃허브 탭에서 해요.</p>`);
    after?.();
  };
}

async function renderPRs(el) {
  const r = await guard(() => api("/api/git/prs"));
  if (!r || !el) return;
  if (!r.gh || r.prs === null) { el.innerHTML = `<p class="faint small">내 노트북에 GitHub CLI(gh)로 로그인하면 PR 목록·PR 원클릭·체크리스트 자동 연결이 켜져요: <span class="kbd">gh auth login</span></p>`; return; }
  const lead = isLead() && S.meta.local;
  el.innerHTML = `<h3>PR</h3>${lead ? `<p class="faint small">GitHub·서버 담당: 열린 PR을 여기서 바로 병합해요</p>` : ""}${r.prs.slice(0, 12).map((p) => `<div class="small row" style="padding:4px 0;border-bottom:1px dashed var(--line);gap:6px">
    <span class="pill ${p.mergedAt ? "done" : p.state === "OPEN" ? "manual" : "todo"}">${p.mergedAt ? "병합" : p.state === "OPEN" ? "열림" : "닫힘"}</span>
    <a href="${esc(p.url)}" target="_blank" rel="noopener" style="flex:1">#${p.number} ${esc(p.title)}</a>
    ${p.state === "OPEN" ? `<span title="자동 검사">${p.checks === "ok" ? "✔ 검사" : p.checks === "fail" ? "✘ 검사" : p.checks === "running" ? "… 검사" : ""}</span>` : ""}
    <span class="faint">${esc(p.author?.login || "")}</span>
    ${lead && p.state === "OPEN" ? `<button class="btn sm primary" data-merge="${p.number}" data-checks="${esc(p.checks || "")}">병합</button>` : ""}</div>`).join("") || `<span class="faint small">PR이 아직 없어요</span>`}`;
  $$("[data-merge]", el).forEach((b) => (b.onclick = async () => {
    const warn = b.dataset.checks === "fail" ? "\n\n⚠ 자동 검사가 실패한 PR이에요." : b.dataset.checks === "running" ? "\n\n자동 검사가 아직 도는 중이에요." : "";
    if (!confirm(`PR #${b.dataset.merge}를 main에 병합할까요? (squash · 브랜치 삭제)${warn}`)) return;
    const res = await guard(() => api("/api/git/pr/merge", { method: "POST", body: { number: +b.dataset.merge, method: "squash" } }));
    if (res) { toast("병합했어요. 팀원은 '최신 main 받기'로 받아요"); renderPRs(el); loadGit(); }
  }));
}

// ------------------------------------------------------------------ 설정
async function renderSettings(main) {
  const me = member(S.me) || { name: S.me || "", roles: [], github: "", git_names: [], prefs: {} };
  const authors = S.meta.local ? (await guard(() => api("/api/git/authors"))) || [] : [];
  const roles = S.spec.roles || [];
  main.innerHTML = `<div class="grid g-dash">
    <section class="card c6"><h2 style="margin-bottom:12px">내 프로필</h2>
      ${S.me ? `<div class="col">
        <div class="row">${avatar(S.me, true)}<div><b style="font-size:16px">${esc(S.me)}</b><div class="muted small">${me.github ? "@" + esc(me.github) : "GitHub 미연결"}</div></div>
          <button class="btn sm right" data-act="pick-me">다른 사람으로</button></div>
        <label class="f">내 역할 (여러 개 가능)<div class="row">${roles.map((r) => `<label class="chip role" style="${rc(r.id)};cursor:pointer"><input type="checkbox" data-role="${r.id}" ${(me.roles || []).includes(r.id) ? "checked" : ""}> ${esc(r.label)}</label>`).join("")}</div></label>
        <label class="f">GitHub 아이디 <span class="faint">공개 프로필로 확인하고 사진을 가져와요. PR·커밋이 내 이름으로 연결돼요</span>
          <div class="row"><input id="s-gh" value="${esc(me.github || "")}" placeholder="github-id" style="flex:1"><button class="btn" id="s-gh-go">연결</button></div></label>
        ${S.meta.local && S.meta.gh_login ? `<div class="small muted">이 컴퓨터의 gh 로그인: <b>@${esc(S.meta.gh_login)}</b></div>` : ""}
        <label class="f">내 커밋 이름 <span class="faint">git log에 찍히는 이름을 나와 연결 (이 저장소 기록에서 고르기)</span>
          ${authors.length ? `<div class="row">${authors.map((a) => `<label class="chip" style="cursor:pointer"><input type="checkbox" data-author="${esc(a)}" ${(me.git_names || []).includes(a) ? "checked" : ""}> ${esc(a)}</label>`).join("")}</div>`
            : `<input id="s-gitnames" value="${esc((me.git_names || []).join(", "))}" placeholder="쉼표로 구분">`}</label>
        <div class="row"><label class="f">화면 테마<select id="s-theme">${[["system", "시스템 따라"], ["light", "밝게"], ["dark", "어둡게"]].map(([v, l]) => `<option value="${v}" ${(me.prefs?.theme || "system") === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>
          <label class="f">처음 열 탭<select id="s-start"><option value="home">홈</option>${roles.map((r) => `<option value="role/${r.id}" ${me.prefs?.start === "role/" + r.id ? "selected" : ""}>${esc(r.label)}</option>`).join("")}</select></label></div>
        <div class="row"><button class="btn primary" id="s-save">저장</button></div>
      </div>` : `<p>먼저 작업자를 골라 주세요.</p><button class="btn primary" data-act="pick-me">작업자 고르기</button>`}
    </section>
    <section class="card c6"><h2 style="margin-bottom:12px">팀원</h2>
      <table class="tbl"><tr><th></th><th>이름</th><th>역할</th><th>GitHub</th><th></th></tr>${S.members.map((m) => `<tr><td>${avatar(m.name)}</td><td><b>${esc(m.name)}</b></td>
        <td>${(m.roles || []).map(roleChip).join(" ")}</td><td class="small">${m.github ? `<a href="https://github.com/${esc(m.github)}" target="_blank" rel="noopener">@${esc(m.github)}</a>` : '<span class="faint">-</span>'}</td>
        <td><button class="btn sm ghost danger" data-del-m="${esc(m.name)}">×</button></td></tr>`).join("")}</table>
      <div class="row" style="margin-top:10px"><input id="s-new" placeholder="새 팀원 이름"><button class="btn" id="s-add">추가</button></div>
      <h2 style="margin:20px 0 10px">접속 안내</h2>
      <div class="kv-list"><span class="muted">팀원 주소</span><code>${esc(S.meta.lan_url)}/console/</code>
        ${S.meta.pin ? `<span class="muted">팀 PIN</span><b class="mono" style="font-size:18px">${esc(S.meta.pin)}</b>` : ""}
        <span class="muted">버전</span><span>${esc(S.meta.version)}</span></div>
      ${S.meta.pin ? `<button class="btn" style="margin-top:10px" id="s-invite">팀원 안내 문구 복사</button>` : `<p class="faint small">PIN은 팀 서버 컴퓨터에서 연 설정 화면에만 보여요.</p>`}
      <p class="faint small" style="margin-top:10px">같은 와이파이여야 열려요. 안 열리면 팀 서버 컴퓨터의 방화벽에서 Python 허용(개인/공용 네트워크)을 확인하세요.</p>
    </section>
    <section class="card c12" id="sched"></section></div>`;
  renderScheduleCard($("#sched"));
  if (!S.me) return;
  const save = async (extra = {}) => {
    const body = { name: S.me, roles: $$("[data-role]").filter((c) => c.checked).map((c) => c.dataset.role),
      git_names: authors.length ? $$("[data-author]").filter((c) => c.checked).map((c) => c.dataset.author) : ($("#s-gitnames")?.value || "").split(",").map((s) => s.trim()).filter(Boolean),
      prefs: { ...(me.prefs || {}), theme: $("#s-theme").value, start: $("#s-start").value }, ...extra };
    if (await guard(() => api("/api/members", { method: "POST", body }), "저장했어요")) { LS.set("theme", body.prefs.theme); await loadMembers(); applyTheme(); renderMe(); renderSettings(main); }
  };
  $("#s-save").onclick = () => save();
  $("#s-gh-go").onclick = async () => {
    const r = await guard(() => api("/api/profile/github", { method: "POST", body: { name: S.me, github: $("#s-gh").value } }));
    if (r) { toast(r.verified ? `@${r.github} 연결했어요` : "저장했어요 (인터넷이 안 돼서 아이디 확인은 못 했어요)"); await loadMembers(); renderMe(); renderSettings(main); }
  };
  $("#s-add").onclick = async () => { const n = $("#s-new").value.trim(); if (n && await guard(() => api("/api/members", { method: "POST", body: { name: n } }), "추가했어요")) { await loadMembers(); renderSettings(main); } };
  $$("[data-del-m]").forEach((b) => (b.onclick = async () => { if (confirm(`${b.dataset.delM} 님을 팀원 목록에서 뺄까요? (체크리스트 기록은 남아요)`) && await guard(() => api("/api/members/delete", { method: "POST", body: { name: b.dataset.delM } }))) { await loadMembers(); renderSettings(main); } }));
  $("#s-invite") && ($("#s-invite").onclick = () => copy(`[${S.spec.title || "팀"} 편집툴]\n같은 와이파이에서 열기: ${S.meta.lan_url}/console/\n팀 PIN: ${S.meta.pin}\n처음 열면 내 이름을 고르고, 설정에서 역할과 GitHub 아이디를 연결해 주세요.`, "안내 문구를 복사했어요. 팀 채널에 붙여 넣어요"));
}

// ------------------------------------------------------------------ 설정: 일정 · 타임아웃
function renderScheduleCard(el) {
  const ev = JSON.parse(JSON.stringify(S.schedule || {}));
  ev.milestones = ev.milestones || [];
  ev.stage_deadlines = ev.stage_deadlines || {};
  const toLocal = (iso) => { if (!iso) return ""; const d = new Date(iso); if (isNaN(d)) return ""; const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
  const toIso = (v) => (v ? new Date(v).toISOString() : "");
  const stages = S.checklist?.stages || ["초기 세팅", "준비", "첫 연결", "완성", "발표"];
  const draw = () => {
    el.innerHTML = `<div class="card-h"><h2>일정 · 타임아웃</h2><span class="faint small">팀 전체가 같이 봐요 (${S.schedule.store === "db" ? "공유 DB" : "project.json"})</span>
        <button class="btn sm right" id="sc-notif">${window.Notification && Notification.permission === "granted" ? "브라우저 알림 켜짐" : "브라우저 알림 켜기"}</button></div>
      <div class="grid" style="grid-template-columns:repeat(3,1fr)">
        <label class="f">행사 이름<input id="sc-name" value="${esc(ev.name || "")}"></label>
        <label class="f">시작<input type="datetime-local" id="sc-start" value="${toLocal(ev.start)}"></label>
        <label class="f">제출 (카운트다운 기준)<input type="datetime-local" id="sc-end" value="${toLocal(ev.end)}"></label></div>
      <h3 style="margin:16px 0 6px">마일스톤</h3>
      <table class="tbl"><tr><th style="width:240px">언제</th><th>무엇</th><th></th></tr><tbody id="sc-ms">${ev.milestones.map((m, i) => `<tr>
        <td><input type="datetime-local" data-ms-at="${i}" value="${toLocal(m.at)}"></td><td><input data-ms-label="${i}" value="${esc(m.label)}" style="width:100%"></td>
        <td><button class="btn sm ghost danger" data-ms-del="${i}">×</button></td></tr>`).join("")}</tbody></table>
      <button class="btn sm" id="sc-add" style="margin-top:6px">+ 마일스톤</button>
      <h3 style="margin:16px 0 6px">단계별 마감 (타임박스)</h3>
      <p class="faint small">마감이 지났는데 그 단계 항목이 남아 있으면 홈과 체크리스트에 '시간 초과'가 뜨고, 건너뛸 항목을 고르게 해요.</p>
      <div class="grid" style="grid-template-columns:repeat(4,1fr)">${stages.map((st) => `<label class="f">${esc(st)}<input type="datetime-local" data-dl="${esc(st)}" value="${toLocal(ev.stage_deadlines[st])}"></label>`).join("")}</div>
      <h3 style="margin:16px 0 6px">미리 알림</h3>
      <div class="row"><input id="sc-alerts" value="${esc((ev.alerts || [30, 10]).join(", "))}" style="width:160px"><span class="faint small">분 전 (쉼표로). 마일스톤·단계 마감·제출 시각마다 화면 알림 + 브라우저 알림</span>
        <button class="btn primary right" id="sc-save">일정 저장</button></div>`;
    const read = () => {
      ev.name = $("#sc-name", el).value; ev.start = toIso($("#sc-start", el).value); ev.end = toIso($("#sc-end", el).value);
      ev.milestones = $$("[data-ms-at]", el).map((x) => ({ at: toIso(x.value), label: $(`[data-ms-label="${x.dataset.msAt}"]`, el).value })).filter((m) => m.at);
      ev.stage_deadlines = Object.fromEntries($$("[data-dl]", el).map((x) => [x.dataset.dl, toIso(x.value)]).filter(([, v]) => v));
      ev.alerts = $("#sc-alerts", el).value.split(",").map((x) => parseInt(x)).filter((x) => x > 0);
    };
    $("#sc-add", el).onclick = () => { read(); ev.milestones.push({ at: "", label: "" }); draw(); };
    $$("[data-ms-del]", el).forEach((b) => (b.onclick = () => { read(); ev.milestones.splice(+b.dataset.msDel, 1); draw(); }));
    $("#sc-notif", el).onclick = async () => { if (window.Notification) { await Notification.requestPermission(); draw(); } else toast("이 브라우저는 알림을 지원하지 않아요", true); };
    $("#sc-save", el).onclick = async () => {
      read();
      ev.milestones.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
      const r = await guard(() => api("/api/schedule", { method: "POST", body: ev }), "일정을 저장했어요");
      if (r) { await loadSchedule(); renderClock(); if (r.store === "project.json") toast("DB가 없어 project.json에 저장했어요 (깃허브로 공유)"); }
    };
  };
  draw();
}

// ------------------------------------------------------------------ 작업자 고르기
function pickMe() {
  const m = modal(`<h2>누가 작업하나요?</h2><p class="muted small">로그인이 아니라 기록용 이름이에요. 이 브라우저에 기억돼요.</p>
    <div class="pick">${S.members.map((x) => `<button data-pick="${esc(x.name)}">${avatar(x.name, true)}<b>${esc(x.name)}</b><span class="faint small">${(x.roles || []).map((r) => esc(roleOf(r).label)).join(" · ")}</span></button>`).join("")}</div>
    <div class="row"><input id="pick-new" placeholder="목록에 없으면 이름 입력" style="flex:1"><button class="btn" id="pick-add">추가하고 고르기</button></div>`);
  const choose = async (name) => {
    S.me = name; LS.set("me", name); m.remove();
    if (!member(name)) { await guard(() => api("/api/members", { method: "POST", body: { name, log: false } })); await loadMembers(); }
    applyTheme(); renderMe(); render();
    if (S.git?.protected && !sessionStorage.getItem("tc.browseOnly")) branchModal();
  };
  $$("[data-pick]", m).forEach((b) => (b.onclick = () => choose(b.dataset.pick)));
  $("#pick-add", m).onclick = () => { const n = $("#pick-new", m).value.trim(); if (n) choose(n); };
}

// ------------------------------------------------------------------ 이벤트 (위임)
document.addEventListener("click", async (e) => {
  const t = e.target.closest("[data-toggle],[data-act],[data-go],[data-copy-prompt],[data-manual],[data-note],[data-del-item],[data-open],[data-skip]");
  if (!t) return;
  if (t.dataset.toggle !== undefined && !e.target.closest("select,a,input,button")) {
    const id = t.dataset.toggle;
    S.open.has(id) ? S.open.delete(id) : S.open.add(id);
    const it = S.checklist.items.find((i) => i.id === id);
    t.closest(".item").outerHTML = itemHTML(it);
    return;
  }
  if (t.dataset.go) { location.hash = t.dataset.go; return; }
  if (t.dataset.open) { S.open.add(t.dataset.open); return; }
  if (t.dataset.copyPrompt) { const it = S.checklist.items.find((i) => i.id === t.dataset.copyPrompt); copy(it.ai_prompt, "명령을 복사했어요. Claude Code 같은 AI 코딩 도구에 붙여 넣어요"); return; }
  if (t.dataset.manual !== undefined && t.dataset.v !== undefined) { await setItem({ item_id: t.dataset.manual, manual: t.dataset.v || null, skip_reason: "" }, "저장했어요"); return; }
  if (t.dataset.skip) {
    const reason = prompt("건너뛰는 이유를 한 줄로 적어 주세요 (예: 이번 해커톤은 로그인 없이 진행)");
    if (reason && reason.trim()) await setItem({ item_id: t.dataset.skip, manual: "skip", skip_reason: reason.trim() }, "건너뛰었어요");
    return;
  }
  if (t.dataset.note) { await setItem({ item_id: t.dataset.note, note: $(`[data-note-in="${CSS.escape(t.dataset.note)}"]`).value }, "메모 저장"); return; }
  if (t.dataset.delItem) {
    if (!confirm(`'${t.dataset.title}' 할 일을 지울까요?`)) return;
    if (await guard(() => api("/api/checklist/delete", { method: "POST", body: { item_id: t.dataset.delItem, title: t.dataset.title } }), "지웠어요")) { await loadChecklist(); rerenderChecklists(); }
    return;
  }
  const act = t.dataset.act;
  if (act === "refresh") { await api("/api/checklist/refresh", { method: "POST" }); await Promise.all([loadChecklist(), loadHealth(), loadActivity()]); render(); toast("다시 확인했어요"); }
  if (act === "pick-me") pickMe();
  if (act === "branch") { await loadGit(); branchModal(true); }
  if (act === "integrate") {
    const m = modal(`<h2>통합 명령</h2><div class="faint">남은 일을 모으는 중… (API를 하나씩 불러 봐요)</div>`, { wide: true });
    const r = await guard(() => api("/api/integrate"));
    if (!r) { m.remove(); return; }
    const c = r.counts;
    $(".modal", m).innerHTML = `<div class="row"><h2>통합 명령</h2><button class="btn primary right" id="ig-copy">명령 복사</button>${typeof aiButtonsHTML === "function" ? aiButtonsHTML() : ""}</div>
      <p class="muted small">main(또는 통합 브랜치)에서 이 명령을 Claude Code에 넣고, <code>python scripts/check.py</code>가 통과할 때까지 반복해요.</p>
      <div class="row">${[["API", c.api], ["화면", c.screens], ["피드백", c.feedback], ["안 쓴 이미지", c.unused_assets], ["토큰 밖 색", c.lint], ["남은 할 일", c.items]]
        .map(([k, v]) => `<span class="pill ${v ? "partial" : "done"}">${k} ${v}</span>`).join("")}</div>
      <pre class="term" style="max-height:55vh">${esc(r.prompt)}</pre>`;
    $("#ig-copy", m).onclick = () => copy(r.prompt, "통합 명령을 복사했어요");
    m._prompt = r.prompt; m._title = "통합 명령";
  }
  if (act === "add-item") {
    const roles = S.spec.roles || [];
    const m = modal(`<h2>할 일 추가</h2><label class="f">할 일<input id="ai-title" placeholder="예: 온보딩 화면 문구 다듬기"></label>
      <label class="f">자세히 (선택)<textarea id="ai-detail" rows="3"></textarea></label>
      <div class="row"><label class="f">역할<select id="ai-role">${roles.map((r) => `<option value="${r.id}" ${t.dataset.role === r.id ? "selected" : ""}>${esc(r.label)}</option>`).join("")}</select></label>
        <label class="f">단계<select id="ai-stage">${S.checklist.stages.map((s) => `<option ${s === "완성" ? "selected" : ""}>${s}</option>`).join("")}</select></label>
        <label class="f">담당<select id="ai-owner"><option value="">없음</option>${S.members.map((x) => `<option ${x.name === S.me ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label></div>
      <div class="row"><button class="btn primary right" id="ai-ok">추가</button></div>`);
    $("#ai-ok", m).onclick = async () => {
      const body = { title: $("#ai-title", m).value, detail: $("#ai-detail", m).value, role: $("#ai-role", m).value, stage: $("#ai-stage", m).value, owner: $("#ai-owner", m).value };
      if (await guard(() => api("/api/checklist/add", { method: "POST", body }), "추가했어요")) { m.remove(); await loadChecklist(); rerenderChecklists(); renderTabs(); }
    };
  }
});

document.addEventListener("change", async (e) => {
  const t = e.target;
  if (t.dataset.owner !== undefined) { await setItem({ item_id: t.dataset.owner, owner: t.value || null }, t.value ? `담당: ${t.value}` : "담당 없음"); return; }
  if (t.dataset.step !== undefined) { await setItem({ item_id: t.dataset.step, step: +t.dataset.i, done: t.checked }); return; }
  if (t.dataset.filter) { S.filters[t.dataset.filter] = t.value; LS.set("filters", S.filters); rerenderChecklists(); }
});

$("#me-btn").onclick = pickMe;
window.addEventListener("hashchange", () => { render(); pingPresence(); });
matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", applyTheme);

async function pingPresence() {
  if (!S.me) return;
  let on = [];
  try { on = await api("/api/presence", { method: "POST", body: { page: location.hash.replace(/^#\//, "") || "home" } }); } catch { return; }
  $("#online").innerHTML = on.map((o) => {
    const role = (o.page || "").startsWith("role/") ? roleOf(o.page.split("/")[1]).label : { home: "홈", git: "깃허브", settings: "설정" }[o.page] || "";
    return avatar(o.member).replace('<span class="avatar"', `<span class="avatar" title="${esc(o.member)} · ${esc(role)} 보는 중"`);
  }).join("");
}

// 다른 팀원이 바꾼 것도 보이게 20초마다 새로 읽는다 (입력 중이면 건너뜀)
let POLLING = false;   // 앞 갱신이 아직 안 끝났으면 이번 갱신은 건너뛴다 (요청이 쌓여 느려지는 것 방지)
async function poll() {
  if (document.hidden || POLLING) return;
  POLLING = true;
  try {
    pingPresence();
    const a = document.activeElement;
    const typing = a && ["INPUT", "TEXTAREA"].includes(a.tagName) && $("#main").contains(a);
    const r = parseRoute();
    await Promise.all([loadChecklist(), loadHealth(), r.page === "home" ? loadActivity() : null, loadGit(), loadSchedule()]);
    renderTabs();
    if (typing || document.querySelector(".modal-bg")) return;
    if (r.page === "home") renderHome($("#main"));
    else if (r.page === "role") rerenderChecklists();
  } finally {
    POLLING = false;
  }
}

async function boot() {
  applyTheme();
  try { await loadMeta(); }
  catch (e) { $("#main").innerHTML = `<div class="banner bad">${esc(e.message)}</div>`; return; }
  await loadMembers();
  // 팀 서버 컴퓨터에서 gh 로그인 아이디가 팀원과 맞으면 자동 선택
  if (!S.me && S.meta.gh_login) {
    const hit = S.members.find((m) => (m.github || "").toLowerCase() === S.meta.gh_login.toLowerCase());
    if (hit) { S.me = hit.name; LS.set("me", hit.name); }
  }
  applyTheme(); renderMe();
  await loadSchedule();
  renderClock(); setInterval(renderClock, 1000);
  await Promise.all([loadChecklist(), loadHealth(), loadActivity()]);
  if (!location.hash) { const start = (member(S.me) || {}).prefs?.start; if (start && start !== "home") location.hash = "#/" + start; }
  render();
  await loadGit();
  if (!S.me) pickMe();
  else if (S.git?.protected && !sessionStorage.getItem("tc.browseOnly")) branchModal();
  pingPresence();
  setInterval(poll, 20000);
}
window.addEventListener("DOMContentLoaded", boot);   // 도구 파일(plan.js · design.js · preview.js)이 먼저 읽히도록
