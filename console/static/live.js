/* 실시간 공유 · VS Code 열기 · Claude Code 붙여넣기 (app.js 다음에 읽힘)
 *  - /api/events(SSE)로 팀원 변경을 받아 화면을 바로 다시 그린다 (입력 중이면 '새로 보기' 띠만)
 *  - vscode://file/... 링크로 내 노트북 VS Code에서 파일을 연다
 *  - 'Claude Code에 붙여넣기' → VS Code의 Claude Code 채팅을 열어 명령을 입력칸에 채운다 (같은 채팅 이어 쓰기, 보내기는 사람이)
 */
"use strict";

const LIVE = { es: null, state: "off", last: null, pending: [] };

const LABELS = [
  [/^project\.json$/, "화면 목록·설정"], [/^docs\/spec\/ia/, "IA"], [/^docs\/spec\/requirements/, "요구사항"], [/^docs\/spec\/features/, "기능정의서"],
  [/^design\/screens\//, "화면 시안·메모"], [/^design\/feedback\//, "화면 피드백"], [/^design\/components\//, "컴포넌트"], [/^design\/links\//, "피그마·링크"],
  [/^design\/assets\/|\/assets\/ui\//, "버튼·이미지"], [/\/copy\//, "화면 문구"], [/tokens\.(css|json)$/, "디자인 토큰"], [/^ai\//, "AI 프롬프트·평가"],
];
const labelOf = (p) => (LABELS.find(([re]) => re.test(p)) || [null, p])[1];

function isEditing() {
  const a = document.activeElement;
  return (a && ["INPUT", "TEXTAREA", "SELECT"].includes(a.tagName) && $("#main").contains(a)) || !!document.querySelector(".modal-bg")
    || !!document.querySelector(".pv-svg.drawing, #pv-draw.on, .pv-draw-on");
}

function liveChip() {
  let el = $("#live-chip");
  if (!el) {
    el = document.createElement("span");
    el.id = "live-chip";
    el.className = "dot";
    $("#dots")?.before(el);
  }
  const map = { on: ["ok", "실시간", "팀원 변경이 바로 보여요 (공유 DB)"], off: ["warn", "혼자", ".env에 DATABASE_URL이 없어 이 노트북 안에서만 저장돼요"],
    down: ["bad", "끊김", "공유 DB와 연결이 끊겼어요. 다시 연결 중…"] };
  const [cls, text, tip] = map[LIVE.state] || map.off;
  el.className = "dot " + cls;
  el.textContent = text;
  el.title = tip + (LIVE.last ? ` · 마지막 받음 ${LIVE.last}` : "");
  el.style.cursor = "pointer";
  el.onclick = () => (location.hash = "#/settings");
}

function showPendingBar() {
  if (!LIVE.pending.length || $("#live-bar")) return;
  const bar = document.createElement("div");
  bar.id = "live-bar";
  bar.className = "banner info";
  bar.style.cssText = "position:sticky;top:0;z-index:5;margin-bottom:10px";
  bar.innerHTML = `<span>팀원이 <b>${esc([...new Set(LIVE.pending.map(labelOf))].join(", "))}</b>을(를) 바꿨어요. 입력 중이라 화면을 그대로 뒀어요.</span>
    <button class="btn sm primary right">새로 보기</button>`;
  $("button", bar).onclick = () => { LIVE.pending = []; bar.remove(); render(); };
  $("#main").prepend(bar);
}

async function onFiles(ev) {
  const paths = ev.paths || [];
  LIVE.last = new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  liveChip();
  if (paths.includes("project.json")) await loadMeta().catch(() => {});
  const what = [...new Set(paths.map(labelOf))].slice(0, 3).join(", ");
  toast(`${ev.by ? esc(ev.by) + "님이 " : "팀원이 "}${what}${ev.deleted ? "에서 지웠어요" : "을(를) 바꿨어요"}`);
  const r = parseRoute();
  if (isEditing() || r.page === "preview") { LIVE.pending.push(...paths); return showPendingBar(); }
  LIVE.pending = [];
  render();
}

function sseConnect() {
  if (LIVE.es) LIVE.es.close();
  const pin = LS.get("pin");
  const es = new EventSource("/api/events" + (pin && !S.meta.local ? "?pin=" + encodeURIComponent(pin) : ""));
  LIVE.es = es;
  es.onopen = () => { LIVE.state = S.meta.live ? "on" : "off"; liveChip(); };
  es.onerror = () => { if (S.meta.live) { LIVE.state = "down"; liveChip(); } };
  es.onmessage = async (m) => {
    let ev;
    try { ev = JSON.parse(m.data); } catch { return; }
    if (ev.type === "files") onFiles(ev);
    else if (ev.type === "state") poll();
    else if (ev.type === "saved") { LIVE.state = "on"; liveChip(); }
  };
}

// ------------------------------------------------------------------ VS Code
function vsHref(rel) {
  if (!S.meta.root) return "";
  const root = S.meta.root.replace(/\\/g, "/").replace(/\/$/, "");
  return "vscode://file/" + encodeURI(root + (rel ? "/" + rel.replace(/^\//, "") : ""));
}
function vsLink(rel, label = "VS Code") {
  const h = vsHref(rel);
  return h ? `<a class="vs-link small" href="${esc(h)}" title="내 노트북 VS Code에서 열기: ${esc(rel || "프로젝트 폴더")}">${esc(label)}</a>` : "";
}

// ------------------------------------------------------------------ Claude Code: VS Code 채팅에 붙여넣기 (보내기는 사람이)
const CLAUDE = { status: null, last: null };
async function claudeStatus(force) {
  if (!S.meta.local) return null;
  if (CLAUDE.status && !force) return CLAUDE.status;
  CLAUDE.status = await api("/api/claude/session").catch(() => null);
  return CLAUDE.status;
}

function openUrl(url) {
  CLAUDE.last = url;                       // 확인용
  const a = document.createElement("a");
  a.href = url;
  a.style.display = "none";
  document.body.append(a);
  a.click();
  a.remove();
}

/** 명령을 VS Code의 Claude Code 채팅 입력칸에 넣는다. 같은 채팅을 이어서 쓰고, 보내기·수정은 사람이 한다. */
async function openClaude(prompt, title, opts = {}) {
  if (!S.meta.local) return toast("Claude Code 붙여넣기는 내 노트북에서 연 편집툴(localhost)에서만 돼요", true);
  const r = await guard(() => api("/api/claude/open", { method: "POST", body: { prompt, title, new: !!opts.new } }));
  if (!r) return;
  openUrl(r.folder_url);                   // 이 프로젝트 폴더의 VS Code 창을 앞으로
  setTimeout(() => openUrl(r.url), 1200);  // 그 창에서 Claude Code 탭 열고 입력칸 채우기
  const m = modal(`<div class="row"><h2 style="margin:0">Claude Code에 붙여넣었어요</h2>
      <span class="pill ${r.new ? "manual" : "done"}">${r.new ? "새 채팅" : "이어서 쓰는 채팅"}</span></div>
    <p class="small" style="margin:10px 0 6px">VS Code에서 명령을 확인·수정한 뒤 <b>Enter</b>로 보내세요. 추가 질문도 그 채팅에서 이어서 하면 돼요.</p>
    ${r.new ? `<p class="faint small">처음 보내면 이 채팅이 이 프로젝트의 기본 채팅이 돼요. 다음부터는 버튼을 누를 때마다 같은 채팅에 붙여넣어요.</p>`
      : `<p class="faint small">채팅: <code>${esc((r.session || "").slice(0, 8))}</code>${r.current?.first ? ` · "${esc(r.current.first)}"` : ""}</p>`}
    ${r.prompt_file ? `<div class="banner info small">명령이 길어서 파일로 넣었어요: <code>${esc(r.prompt_file)}</code> ${vsLink(r.prompt_file, "VS Code에서 열어 고치기")}</div>` : ""}
    <details class="small" style="margin-top:8px"><summary>VS Code가 안 열리면</summary>
      <ul style="padding-left:18px;margin:6px 0"><li>VS Code와 Claude Code 확장이 설치돼 있어야 해요. 브라우저가 'Visual Studio Code 열기'를 물으면 허용</li>
      <li>VS Code에서 이 프로젝트 폴더가 열린 창이 앞에 있어야 같은 채팅을 찾아요</li>
      <li>그래도 안 되면 '명령 복사' 후 Claude Code 입력칸에 붙여넣기</li></ul></details>
    <div class="row" style="margin-top:10px"><button class="btn" id="oc-copy">명령 복사</button>
      ${r.new ? "" : `<button class="btn" id="oc-new" title="지금 채팅은 두고 새 채팅에 붙여넣기">새 채팅에 붙여넣기</button>`}
      <button class="btn primary right" id="oc-again">다시 열기</button></div>`);
  $("#oc-copy", m).onclick = () => copy(prompt, "명령을 복사했어요");
  $("#oc-again", m).onclick = () => { openUrl(r.folder_url); setTimeout(() => openUrl(r.url), 1200); };
  $("#oc-new", m) && ($("#oc-new", m).onclick = () => { m.remove(); openClaude(prompt, title, { new: true }); });
}

/** AI 명령이 있는 곳에 붙이는 버튼 */
function aiButtonsHTML() {
  return S.meta.local ? `<button class="btn" data-claude-run title="VS Code의 Claude Code 채팅 입력칸에 넣어요. 확인·수정 후 직접 보내요">Claude Code에 붙여넣기</button>` : "";
}
document.addEventListener("click", (e) => {
  const ci = e.target.closest("[data-claude-item]");
  if (ci) {
    const it = S.checklist.items.find((i) => i.id === ci.dataset.claudeItem);
    if (it) openClaude(it.ai_prompt, it.title);
    return;
  }
  const b = e.target.closest("[data-claude-run]");
  if (!b) return;
  const holder = b.closest("[data-prompt-holder]") || b.closest(".modal-bg");
  const prompt = holder?._prompt || b._prompt;
  if (!prompt) return toast("명령이 아직 없어요", true);
  openClaude(prompt, holder?._title || b.dataset.title || "AI 작업");
});

// ------------------------------------------------------------------ 설정 탭: 실시간 공유 · Claude Code · 공유 링크
async function renderLiveCards(main) {
  const grid = $(".grid", main);
  if (!grid) return;
  const sec = document.createElement("section");
  sec.className = "card c12";
  sec.innerHTML = `<div class="card-h"><h2>실시간 공유 · 도구 연결</h2><span class="muted small">공유 DB · VS Code · Claude Code · 공유 링크</span></div><div id="lv-body" class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px"></div>`;
  grid.append(sec);
  const body = $("#lv-body", sec);
  const [db, st, cl] = await Promise.all([api("/api/live/check-db").catch(() => null), api("/api/live/status").catch(() => null), claudeStatus(true)]);
  const port = (S.spec.ports || {}).service || 8000;
  body.innerHTML = `
    <div class="card"><h3>공유 DB</h3>
      ${db?.ok ? `<p><span class="pill done">연결됨</span> ${esc(db.kind)} · ${db.ms}ms · 공유 파일 ${db.files}개</p>
        <p class="faint small">${esc(db.version || "")}</p>
        <p class="small">동기화: ${st?.ok === false ? `<span class="bad-t">${esc(st.error)}</span>` : `마지막 ${esc(st?.last_sync || "-")} · 받음 ${st?.downloaded ?? 0} · 올림 ${st?.uploaded ?? 0} · git으로 되돌아간 것 복구 ${st?.reverted ?? 0}`}</p>
        ${(st?.conflicts || []).length ? `<div class="banner warn small">동시에 고쳐서 내 쪽 내용을 따로 남긴 파일: ${st.conflicts.map((c) => `<code>${esc(c.path)}</code> → <code>${esc(c.kept)}</code>`).join(", ")}</div>` : ""}
        <button class="btn sm" id="lv-sync">지금 맞추기</button>`
      : `<p><span class="pill ${db?.error?.includes("DATABASE_URL") ? "todo" : "bad"}">${db?.error?.includes("DATABASE_URL") ? "혼자 모드" : "연결 안 됨"}</span> ${esc(db?.error || "")}</p>`}
      <details class="small" style="margin-top:8px"><summary>Supabase로 팀 공유 DB 만들기</summary><ol style="padding-left:18px;margin:6px 0">
        <li>supabase.com에서 새 프로젝트 (무료). DB 비밀번호를 정해 둠</li>
        <li>프로젝트 화면 위쪽 <b>Connect</b> → <b>Session pooler</b> 주소 복사 (학교·행사장 와이파이는 IPv4라 직접 연결 대신 이것)</li>
        <li>팀원 모두 <code>.env</code>의 <code>DATABASE_URL=</code>에 붙여 넣고 <code>[YOUR-PASSWORD]</code>를 비밀번호로 바꿈</li>
        <li>한 명이 <span class="kbd">python -m backend.db_init</span> → 모두 편집툴 다시 켜기</li></ol>
        <p class="faint">주소·비밀번호는 .env에만. 깃허브·대화방에 올리지 않아요. 무료 프로젝트는 1주일 쓰지 않으면 잠들어서, 행사 전날 대시보드에서 Resume을 눌러 둬요.</p></details></div>
    <div class="card"><h3>VS Code · Claude Code</h3>
      ${S.meta.local ? `<p>${vsLink("", "VS Code로 프로젝트 열기")}
          ${cl?.extension?.ok ? `<span class="pill done">Claude Code 확장 있음</span>` : `<span class="pill todo" title="~/.vscode/extensions에서 찾지 못함">확장 확인 못함</span>`}</p>
        <p class="small"><b>이 프로젝트의 Claude Code 채팅</b>: ${cl?.current ? `<code>${esc(cl.current.id.slice(0, 8))}</code> "${esc(cl.current.first || "")}"`
          : cl?.pending ? "새 채팅을 열었어요 — VS Code에서 처음 보내면 여기에 묶여요" : "아직 없음 (붙여넣기 버튼을 누르면 새 채팅)"}</p>
        ${(cl?.recent || []).length ? `<label class="f small">다른 채팅으로 바꾸기<select id="cl-bind"><option value="">— 새 채팅으로 시작 —</option>
          ${cl.recent.map((x) => `<option value="${esc(x.id)}" ${x.id === cl.session ? "selected" : ""}>${esc(x.id.slice(0, 8))} · ${new Date(x.mtime * 1000).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })} · ${esc(x.first || "")}</option>`).join("")}</select></label>` : ""}
        <p class="small muted">AI 명령 옆 <b>'Claude Code에 붙여넣기'</b> → VS Code가 열리고 이 채팅 입력칸에 명령이 들어가요. 고친 뒤 Enter는 직접. 버튼을 누를 때마다 같은 채팅에 이어서 넣어요.</p>`
        : `<p class="muted small">VS Code·Claude Code 버튼은 내 노트북에서 연 편집툴(localhost)에서만 보여요.</p>`}</div>
    <div class="card"><h3>공유 링크 (심사·휴대폰 확인용)</h3>
      <p class="small muted">배포 없이 내 노트북의 서비스를 잠깐 인터넷 주소로 열어요. 끄면(Ctrl+C) 주소도 사라져요.</p>
      <pre class="term small">cloudflared tunnel --url http://localhost:${esc(port)}</pre>
      <p class="small">특정 사람만 들어오게 하려면 <code>--allowed-mail 이메일</code>을 붙여요 (메일로 받은 코드를 넣어야 열림).</p>
      <p class="faint small">공개 주소는 봇이 금방 찾아요. AI 호출 제한(.env의 AI_RATE_PER_MIN · AI_DAILY_LIMIT)을 켜 두고 써요. 심사용 고정 주소는 README '배포'.</p></div>`;
  $("#cl-bind", body) && ($("#cl-bind", body).onchange = async (e) => { if (await guard(() => api("/api/claude/session", { method: "POST", body: { session: e.target.value || null } }), e.target.value ? "이 채팅에 이어서 붙여넣어요" : "다음 붙여넣기는 새 채팅으로 열어요")) CLAUDE.status = null; });
  $("#lv-sync", body) && ($("#lv-sync", body).onclick = async () => { const r = await guard(() => api("/api/live/sync", { method: "POST" })); if (r) { toast(`받음 ${r.down.length} · 올림 ${r.up.length}`); render(); } });
}

// ------------------------------------------------------------------ 연결: 기존 화면에 붙이기
// 공유 DB 동기화 상태를 10초마다 확인해 머리글 점에 반영 (SSE가 살아 있어도 DB가 끊길 수 있음)
setInterval(async () => {
  if (!S.meta?.live || document.hidden) return;
  const st = await api("/api/live/status").catch(() => null);
  if (!st) return;
  const next = st.ok === false ? "down" : "on";
  if (next !== LIVE.state) { LIVE.state = next; liveChip(); }
}, 10000);

// 브라우저는 같은 주소(localhost:8100)에 동시 연결을 6개까지만 연다. 탭마다 실시간 알림(SSE)이 연결 1개를 계속 쥐고 있어서
// 편집툴 탭이 여러 개면 나머지 요청이 브라우저 안에서 줄을 서며 멈춘다 → 안 보는 탭은 SSE를 닫고, 다시 보면 연결하고 밀린 것을 받는다.
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    if (LIVE.es) { LIVE.es.close(); LIVE.es = null; }
  } else if (S.meta && !LIVE.es) {
    sseConnect();
    if (typeof poll === "function") poll();
  }
});

(function hook() {
  const origSettings = renderSettings;
  renderSettings = async function (main) { await origSettings(main); await renderLiveCards(main); };
  const origMeta = loadMeta;
  loadMeta = async function () {
    const r = await origMeta();
    document.body.classList.toggle("is-local", !!S.meta.local);
    if (!LIVE.es) { LIVE.state = S.meta.live ? "on" : "off"; liveChip(); sseConnect(); }
    if (S.meta.local && !$("#vs-open") && S.meta.root) {
      const a = document.createElement("a");
      a.id = "vs-open"; a.className = "dot"; a.textContent = "VS Code"; a.href = vsHref(""); a.title = "내 노트북 VS Code로 이 프로젝트 열기";
      $("#dots")?.after(a);
    }
    return r;
  };
})();
