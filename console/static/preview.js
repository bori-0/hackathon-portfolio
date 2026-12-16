/* 미리보기 (상단 탭) — 기기 크기별 · 여러 크기 한 번에 · 피드백 그리기(펜·네모·화살표·핀) → 글 → 기록 + AI 명령.
 * 바닐라·PWA 화면은 편집툴의 /preview/ 를 거쳐 띄운다(같은 출처). 그래서 그린 자리의 실제 요소를 알아내고 화면을 캡처할 수 있다.
 * React·Expo 개발 서버는 직접 띄우고, 위치(%)만 기록한다.
 */
"use strict";

const PV_DEV = { phone: ["휴대폰", 390, 780], tablet: ["태블릿", 820, 1080], desktop: ["데스크톱", 1280, 800], all: ["여러 크기 한 번에", 0, 0] };
const PV_TOOLS = { pen: "✏️ 펜", rect: "▭ 네모", arrow: "➜ 화살표", pin: "📍 핀" };
const pvKind = () => (hasApp() ? "app" : "frontend");
const pvProxy = () => ["web-vanilla", "mobile-pwa"].includes((S.spec.stack || {}).frontend || "web-vanilla");

function pvUrl(route) {
  const r = route && route !== "/" ? route : "/";
  if (pvProxy()) return `/preview/#${r}`;
  const base = reachable((S.spec.urls || {})[pvKind()] || (S.spec.urls || {}).frontend || "");
  if ((S.spec.stack || {}).frontend === "mobile-expo") return base;
  return base.replace(/\/$/, "") + "/#" + r;
}

function shapeSvg(sh, n, color = "#e8590c") {
  const st = `stroke="${color}" stroke-width="3" fill="none" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round"`;
  let g = "";
  if (sh.type === "pen" && sh.points?.length) g = `<polyline points="${sh.points.map((p) => p.join(",")).join(" ")}" ${st}/>`;
  if (sh.type === "rect") g = `<rect x="${sh.x}" y="${sh.y}" width="${sh.w}" height="${sh.h}" ${st} fill="${color}" fill-opacity=".08"/>`;
  if (sh.type === "arrow") g = `<line x1="${sh.x1}" y1="${sh.y1}" x2="${sh.x2}" y2="${sh.y2}" ${st} marker-end="url(#pv-arrow)"/>`;
  if (sh.type === "pin") g = `<circle cx="${sh.x}" cy="${sh.y}" r="1.4" fill="${color}" stroke="#fff" stroke-width="1" vector-effect="non-scaling-stroke"/>`;
  return g;
}

function bboxOf(shapes) {
  const xs = [], ys = [];
  for (const s of shapes) {
    if (s.type === "pen") s.points.forEach(([x, y]) => { xs.push(x); ys.push(y); });
    if (s.type === "rect") { xs.push(s.x, s.x + s.w); ys.push(s.y, s.y + s.h); }
    if (s.type === "arrow") { xs.push(s.x1, s.x2); ys.push(s.y1, s.y2); }
    if (s.type === "pin") { xs.push(s.x); ys.push(s.y); }
  }
  if (!xs.length) return { x: 0, y: 0, w: 0, h: 0 };
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/** 같은 출처일 때: 그린 자리의 요소를 '사람이 알아볼 수 있는 이름'으로 */
function describeElement(doc, px, py, shapes) {
  try {
    // 화살표는 끝점, 핀은 그 자리, 나머지는 영역 가운데
    let el = doc.elementFromPoint(px, py);
    const arrow = shapes.find((s) => s.type === "arrow");
    if (arrow) el = doc.elementFromPoint((arrow.x2 / 100) * doc.documentElement.clientWidth, (arrow.y2 / 100) * doc.documentElement.clientHeight) || el;
    if (!el || el === doc.body || el === doc.documentElement) return null;
    const pick = el.closest("button, a, input, select, textarea, img, [id], [data-key], [class*=card], li, h1, h2, h3, p, section") || el;
    const part = (e) => {
      let s = e.tagName.toLowerCase();
      if (e.id) return s + "#" + e.id;
      const cls = [...e.classList].filter((c) => !/^(on|active|is-)/.test(c)).slice(0, 2);
      if (cls.length) s += "." + cls.join(".");
      return s;
    };
    const path = [];
    for (let e = pick; e && e !== doc.body && path.length < 4; e = e.parentElement) { path.unshift(part(e)); if (e.id) break; }
    const text = (pick.innerText || pick.value || pick.alt || pick.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 60);
    return { selector: path.join(" > "), text, tag: pick.tagName.toLowerCase() };
  } catch { return null; }
}

async function captureWithShapes(iframe, shapes) {
  try {
    const doc = iframe.contentDocument;
    if (!doc || !window.html2canvas) return "";
    const w = doc.documentElement.clientWidth, h = doc.documentElement.clientHeight;
    const win = iframe.contentWindow;
    const canvas = await html2canvas(doc.documentElement, { x: win.scrollX, y: win.scrollY, width: w, height: h, windowWidth: w, windowHeight: h,
      scale: Math.min(1.5, window.devicePixelRatio || 1), useCORS: true, logging: false, backgroundColor: null,
      // 복제 문서에서 <link> CSS가 안 읽히는 경우가 있어, 지금 적용된 규칙을 <style>로 넣어 준다
      onclone: (cd) => {
        const css = [...doc.styleSheets].map((ss) => { try { return [...ss.cssRules].map((r) => r.cssText).join("\n"); } catch { return ""; } }).join("\n");
        cd.querySelectorAll('link[rel="stylesheet"]').forEach((l) => l.remove());
        const st = cd.createElement("style"); st.textContent = css; cd.head.append(st);
      } });
    const ctx = canvas.getContext("2d");
    const sx = canvas.width / 100, sy = canvas.height / 100;
    ctx.strokeStyle = "#e8590c"; ctx.fillStyle = "#e8590c"; ctx.lineWidth = 4; ctx.lineCap = "round"; ctx.lineJoin = "round";
    for (const s of shapes) {
      ctx.beginPath();
      if (s.type === "pen") s.points.forEach(([x, y], i) => (i ? ctx.lineTo(x * sx, y * sy) : ctx.moveTo(x * sx, y * sy)));
      if (s.type === "rect") ctx.rect(s.x * sx, s.y * sy, s.w * sx, s.h * sy);
      if (s.type === "arrow") {
        const [x1, y1, x2, y2] = [s.x1 * sx, s.y1 * sy, s.x2 * sx, s.y2 * sy];
        ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
        const a = Math.atan2(y2 - y1, x2 - x1);
        ctx.moveTo(x2, y2); ctx.lineTo(x2 - 16 * Math.cos(a - 0.5), y2 - 16 * Math.sin(a - 0.5));
        ctx.moveTo(x2, y2); ctx.lineTo(x2 - 16 * Math.cos(a + 0.5), y2 - 16 * Math.sin(a + 0.5));
      }
      if (s.type === "pin") { ctx.arc(s.x * sx, s.y * sy, 9, 0, Math.PI * 2); ctx.fill(); continue; }
      ctx.stroke();
    }
    return canvas.toDataURL("image/png");
  } catch (e) { console.warn("캡처 실패", e); return ""; }
}

async function renderPreviewInto(box) {
  const screens = S.spec.screens || [];
  const st = { dev: LS.get("pv.dev", hasApp() ? "phone" : "desktop"), route: LS.get("pv.route", screens[0]?.route || "/"),
    draw: false, tool: "pen", shapes: [], drawing: null };
  const sc = () => screens.find((s) => (s.route || "/") === st.route) || screens[0] || { id: "", name: "" };
  box.innerHTML = `<div class="row" style="margin-bottom:10px">
      <select id="pv-route">${screens.map((s) => `<option value="${esc(s.route || "/")}" ${(s.route || "/") === st.route ? "selected" : ""}>${esc(s.name)} ${esc(s.code || s.route || "")}</option>`).join("") || `<option value="/">/</option>`}</select>
      <select id="pv-dev">${Object.entries(PV_DEV).map(([k, v]) => `<option value="${k}" ${k === st.dev ? "selected" : ""}>${v[0]}</option>`).join("")}</select>
      <button class="btn sm" id="pv-reload">새로고침</button><a class="btn sm" id="pv-open" target="_blank" rel="noopener">새 창</a>
      <button class="btn sm primary" id="pv-draw">✏️ 피드백 그리기</button>
      <span class="draw-tools" id="pv-tools" hidden>${Object.entries(PV_TOOLS).map(([k, v]) => `<button class="btn sm ${k === st.tool ? "on" : ""}" data-tool="${k}">${v}</button>`).join("")}
        <button class="btn sm" id="pv-undo" title="마지막 그림 지우기">↶</button></span>
      <span class="faint small right">${pvProxy() ? "편집툴을 거쳐 보는 중 (요소 인식·캡처 가능)" : "개발 서버 직접 (위치만 기록)"}</span></div>
    <div class="preview-wrap" id="pv-wrap" style="gap:18px;flex-wrap:wrap;align-items:flex-start"></div>
    <div id="pv-list" style="margin-top:12px"></div>`;
  const wrap = $("#pv-wrap", box);

  const frame = (d, scale, url, shapes, open) => {
    const [, w, h] = PV_DEV[d];
    return `<div style="display:flex;flex-direction:column;align-items:center;gap:6px">
      <div style="width:${w * scale}px;height:${h * scale}px;position:relative">
        <div class="device ${d === "phone" ? "phone" : ""}" style="width:${w}px;height:${h}px;transform:scale(${scale});transform-origin:0 0;position:absolute;left:0;top:0">
          <iframe src="${esc(url)}" data-dev="${d}"></iframe>
          <svg class="pv-svg" data-dev="${d}" viewBox="0 0 100 100" preserveAspectRatio="none"
            style="position:absolute;inset:0;width:100%;height:100%;${st.draw && st.dev !== "all" ? "cursor:crosshair;background:rgba(59,91,219,.05)" : "pointer-events:none"}">
            <defs><marker id="pv-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#e8590c"/></marker></defs>
            ${open.map((f) => (f.shapes || [{ type: "pin", x: f.x, y: f.y }]).map((s) => shapeSvg(s, 0, "#f08c00")).join("")).join("")}
            <g class="cur">${shapes.map((s) => shapeSvg(s)).join("")}</g>
          </svg>
          ${open.map((f, i) => `<span title="${esc(f.text)} — ${esc(f.by || "")}" style="position:absolute;left:${f.x}%;top:${f.y}%;transform:translate(-50%,-140%);background:#f08c00;color:#fff;border-radius:10px;padding:0 7px;font:700 11px/18px sans-serif;pointer-events:auto">${i + 1}</span>`).join("")}
        </div></div>
      <span class="faint small">${PV_DEV[d][0]} ${w}px</span></div>`;
  };

  let openFb = [];
  const apply = async () => {
    const s = sc();
    const url = pvUrl(st.route);
    $("#pv-open", box).href = url;
    openFb = (await api("/api/design/feedback?status=open")).filter((f) => f.screen === s.id);
    if (st.dev === "all") {
      wrap.innerHTML = ["phone", "tablet", "desktop"].map((d) => frame(d, d === "phone" ? 0.7 : d === "tablet" ? 0.45 : 0.42, url, [], openFb.filter((f) => f.device === d))).join("");
    } else {
      const scale = Math.min(1, Math.max(320, wrap.clientWidth - 40) / PV_DEV[st.dev][1]);
      wrap.innerHTML = frame(st.dev, scale, url, st.shapes, openFb.filter((f) => f.device === st.dev));
      bindDraw();
    }
    $("#pv-list", box).innerHTML = openFb.length ? `<h4>이 화면의 열린 피드백 ${openFb.length}개</h4>${openFb.map((f, i) => `<div class="row small" style="padding:4px 0;border-bottom:1px dashed var(--line)">
        <b>${i + 1}</b><span style="flex:1">${esc(f.text)}${f.element?.selector ? ` <code class="faint">${esc(f.element.selector)}</code>` : ""}</span><span class="faint">${esc(f.by || "")} · ${esc(f.device)}</span>
        <button class="btn sm" data-fbp="${esc(f.id)}">AI 명령</button><button class="btn sm primary" data-fbd="${esc(f.id)}">처리</button></div>`).join("")}` : "";
    $$("[data-fbp]", box).forEach((b) => (b.onclick = () => { const f = openFb.find((x) => x.id === b.dataset.fbp); if (f) feedbackDetail(f, `${s.name} 피드백`, apply); }));
    $$("[data-fbd]", box).forEach((b) => (b.onclick = async () => { if (await guard(() => api("/api/design/feedback/status", { method: "POST", body: { id: b.dataset.fbd, status: "done" } }), "처리했어요")) apply(); }));
  };

  const redrawCur = () => { const g = $(".pv-svg .cur", wrap); if (g) g.innerHTML = st.shapes.map((s) => shapeSvg(s)).join("") + (st.drawing ? shapeSvg(st.drawing) : ""); };
  function bindDraw() {
    const svg = $(".pv-svg", wrap);
    if (!svg || !st.draw) return;
    const pt = (e) => { const r = svg.getBoundingClientRect(); return [+(((e.clientX - r.left) / r.width) * 100).toFixed(1), +(((e.clientY - r.top) / r.height) * 100).toFixed(1)]; };
    svg.onpointerdown = (e) => {
      e.preventDefault(); svg.setPointerCapture(e.pointerId);
      const [x, y] = pt(e);
      st.drawing = st.tool === "pen" ? { type: "pen", points: [[x, y]] } : st.tool === "rect" ? { type: "rect", x, y, w: 0, h: 0, ox: x, oy: y }
        : st.tool === "arrow" ? { type: "arrow", x1: x, y1: y, x2: x, y2: y } : { type: "pin", x, y };
      redrawCur();
    };
    svg.onpointermove = (e) => {
      const d = st.drawing; if (!d) return;
      const [x, y] = pt(e);
      if (d.type === "pen") d.points.push([x, y]);
      if (d.type === "rect") Object.assign(d, { x: Math.min(x, d.ox), y: Math.min(y, d.oy), w: Math.abs(x - d.ox), h: Math.abs(y - d.oy) });
      if (d.type === "arrow") Object.assign(d, { x2: x, y2: y });
      redrawCur();
    };
    svg.onpointerup = () => {
      const d = st.drawing; st.drawing = null; if (!d) return;
      delete d.ox; delete d.oy;
      if (d.type === "pen" && d.points.length > 60) d.points = d.points.filter((_, i) => i % Math.ceil(d.points.length / 60) === 0);
      st.shapes.push(d); redrawCur(); askText();
    };
  }

  function askText() {
    let panel = $("#fb-panel");
    if (panel) return;
    panel = document.createElement("div");
    panel.className = "card fb-panel"; panel.id = "fb-panel";
    panel.innerHTML = `<h3 style="margin-bottom:6px">어떻게 바꿀까요?</h3>
      <p class="faint small">그림을 더 그려도 돼요. 저장하면 그림·글·${pvProxy() ? "가리킨 요소·캡처" : "위치"}가 design/feedback/에 남고 AI 명령이 만들어져요.</p>
      <textarea id="fb-text" rows="4" placeholder="예: 이 버튼을 더 크게, 화면 아래에 고정"></textarea>
      <div class="row" style="margin-top:8px"><button class="btn" id="fb-cancel">지우기</button><button class="btn primary right" id="fb-save">저장 + AI 명령</button></div>`;
    document.body.append(panel);
    $("#fb-text", panel).focus();
    $("#fb-cancel", panel).onclick = () => { st.shapes = []; redrawCur(); panel.remove(); };
    $("#fb-save", panel).onclick = async () => {
      const text = $("#fb-text", panel).value.trim();
      if (!text) return toast("무엇을 바꿀지 적어 주세요", true);
      $("#fb-save", panel).disabled = true; $("#fb-save", panel).textContent = "저장 중…";
      const s = sc();
      const iframe = $(`iframe[data-dev="${st.dev}"]`, wrap);
      const bbox = bboxOf(st.shapes);
      let element = null, image = "", scroll = 0, viewport = null;
      try {
        const doc = iframe.contentDocument;
        if (doc) {
          const w = doc.documentElement.clientWidth, h = doc.documentElement.clientHeight;
          viewport = { w, h }; scroll = Math.round(iframe.contentWindow.scrollY || 0);
          element = describeElement(doc, ((bbox.x + bbox.w / 2) / 100) * w, ((bbox.y + bbox.h / 2) / 100) * h, st.shapes);
          image = await captureWithShapes(iframe, st.shapes);
        }
      } catch { /* 다른 출처면 위치만 */ }
      const r = await guard(() => api("/api/design/feedback", { method: "POST", body: { screen: s.id, route: st.route, device: st.dev, shapes: st.shapes, bbox, element, image, scroll, viewport, text } }));
      panel.remove();
      if (!r) return;
      st.shapes = [];
      const m = modal(`<div class="row"><h2>피드백 저장</h2><button class="btn primary right" id="fb-copy">AI 명령 복사</button>${typeof aiButtonsHTML === "function" ? aiButtonsHTML() : ""}</div>
        ${r.image ? `<img src="/api/design/feedback-image?path=${encodeURIComponent(r.image)}" style="display:block;align-self:center;width:auto;height:auto;max-width:100%;max-height:320px;object-fit:contain;margin:0 auto;border:1px solid var(--line);border-radius:8px">` : ""}
        <pre class="term" style="max-height:40vh">${esc(r.ai_prompt)}</pre>
        <p class="faint small">기록: <code>design/feedback/${esc(r.id)}.json</code>${r.image ? ` · 캡처 <code>${esc(r.image)}</code>` : ""} — 깃허브 탭에서 기록·업로드하면 팀원 AI도 읽어요</p>`, { wide: true });
      $("#fb-copy", m).onclick = () => copy(r.ai_prompt, "AI 명령을 복사했어요");
      m._prompt = r.ai_prompt; m._title = `피드백: ${text.slice(0, 30)}`;
      apply();
    };
  }

  $("#pv-route", box).onchange = (e) => { st.route = e.target.value; LS.set("pv.route", st.route); st.shapes = []; apply(); };
  $("#pv-dev", box).onchange = (e) => { st.dev = e.target.value; LS.set("pv.dev", st.dev); if (st.dev === "all" && st.draw) $("#pv-draw", box).click(); apply(); };
  $("#pv-reload", box).onclick = apply;
  $("#pv-draw", box).onclick = (e) => {
    if (st.dev === "all") return toast("그리기는 한 가지 크기에서만 돼요", true);
    st.draw = !st.draw; e.target.textContent = st.draw ? "그리기 끄기" : "✏️ 피드백 그리기";
    $("#pv-tools", box).hidden = !st.draw;
    if (!st.draw) { st.shapes = []; $("#fb-panel")?.remove(); }
    apply();
  };
  $$("[data-tool]", box).forEach((b) => (b.onclick = () => { st.tool = b.dataset.tool; $$("[data-tool]", box).forEach((x) => x.classList.toggle("on", x === b)); }));
  $("#pv-undo", box).onclick = () => { st.shapes.pop(); redrawCur(); };
  apply();
}

function renderPreviewPage(main) {
  main.innerHTML = `<section class="card"><div class="card-h"><h2>화면 미리보기</h2>
    <span class="muted small">모든 역할이 같이 봐요. '피드백 그리기'로 화면 위에 그리고 글을 남기면 AI 명령이 만들어져요.</span></div><div id="pv-box"></div></section>`;
  renderPreviewInto($("#pv-box"));
}

TOOLS["frontend.preview"] = { label: "화면 미리보기", render: (box) => renderPreviewInto(box) };
TOOLS["app.preview"] = { label: "앱 미리보기", render: (box) => renderPreviewInto(box) };
