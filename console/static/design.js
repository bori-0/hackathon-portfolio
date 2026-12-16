/* 디자인·프론트 도구 — 컴포넌트 (이미지·피그마 링크 → 코드 컴포넌트로 바꾸는 AI 명령).
 * 저장: design/components/<이름>.json · 화면 폴더 components/index.json(미리보기 페이지가 읽음)
 */
"use strict";

async function componentPromptModal(names) {
  const r = await guard(() => api("/api/design/components/prompt", { method: "POST", body: { names } }));
  if (!r) return;
  if (!r.prompt) return toast("만들 컴포넌트가 없어요 (모두 코드로 만들어졌어요)");
  const m = modal(`<div class="row"><h2>컴포넌트 만들기 명령</h2><button class="btn primary right" id="cp-copy">명령 복사</button>${typeof aiButtonsHTML === "function" ? aiButtonsHTML() : ""}</div>
    <p class="muted small">Claude Code 같은 AI 코딩 도구에 붙여 넣어요. 피그마 링크가 있으면 Figma MCP로 읽고, 없으면 올린 이미지를 보고 만들어요.</p>
    <pre class="term" style="max-height:55vh">${esc(r.prompt)}</pre>`, { wide: true });
  $("#cp-copy", m).onclick = () => copy(r.prompt, "명령을 복사했어요");
  m._prompt = r.prompt; m._title = "컴포넌트 만들기";
}

/** 버튼·이미지 카드의 '→ 컴포넌트로' */
async function assetToComponent(a) {
  if (!a) return;
  const comps = await api("/api/design/components");
  const m = modal(`<h2>컴포넌트로 만들기</h2>
    <p class="muted small"><code>${esc(a.file)}</code>를 참고해서 코드 컴포넌트를 만드는 AI 명령을 만들어요. 같은 컴포넌트의 다른 상태 이미지면 기존 컴포넌트에 붙여요.</p>
    <label class="f">어디에<select id="ac-target"><option value="">새 컴포넌트</option>${comps.map((c) => `<option value="${esc(c.file_name)}">${esc(c.name)} (${esc(c.file_name)})</option>`).join("")}</select></label>
    <div class="row" id="ac-new"><label class="f" style="flex:1">이름<input id="ac-name" value="${esc(a.label || a.name)}"></label>
      <label class="f" style="flex:1">파일 이름 (영문)<input id="ac-file" placeholder="StartButton"></label></div>
    <label class="f">변형(상태)<input id="ac-var" value="${esc({ default: "기본", hover: "마우스 올림", pressed: "눌림", disabled: "비활성" }[a.state] || "기본 · 눌림 · 비활성")}"></label>
    <label class="f">피그마 노드 링크 (있으면)<input id="ac-figma" placeholder="https://www.figma.com/design/...?node-id=..."></label>
    <div class="row"><button class="btn primary right" id="ac-go">저장하고 AI 명령 보기</button></div>`);
  $("#ac-target", m).onchange = (e) => ($("#ac-new", m).style.display = e.target.value ? "none" : "");
  $("#ac-go", m).onclick = async () => {
    const target = $("#ac-target", m).value;
    const cur = comps.find((c) => c.file_name === target);
    const body = cur ? { ...cur, assets: [a.file], figma: $("#ac-figma", m).value.trim() || cur.figma }
      : { name: $("#ac-name", m).value.trim(), file_name: $("#ac-file", m).value.trim(), variants: $("#ac-var", m).value, screens: a.screen, assets: [a.file], figma: $("#ac-figma", m).value.trim() };
    const r = await guard(() => api("/api/design/components", { method: "POST", body }));
    if (!r) return;
    m.remove();
    componentPromptModal([r.file_name]);
  };
}

TOOLS["design.components"] = {
  label: "컴포넌트",
  async render(box) {
    const list = await api("/api/design/components");
    const unmade = list.filter((c) => !c.made);
    const previewHref = (typeof pvUrl === "function" ? pvUrl("/") : "").replace(/#.*$/, "").replace(/\/?$/, "/") + "components.html";
    box.innerHTML = `<p class="muted small">버튼·카드·탭바처럼 화면마다 다시 쓰는 조각이에요. 이미지·피그마 링크를 근거로 AI가 코드로 만들고, 코드 파일이 생기면 자동으로 '만듦'이 돼요.
      업로드는 '버튼·이미지'에서, 공통 컴포넌트 목록은 엑셀 가져오기로도 채워져요.</p>
      <div class="row" style="margin-bottom:10px"><span class="pill ${unmade.length ? "partial" : "done"}">안 만든 것 ${unmade.length} / ${list.length}</span>
        <a class="btn sm" href="${esc(previewHref)}" target="_blank" rel="noopener" title="화면 개발 서버의 components.html">컴포넌트 미리보기 페이지</a>
        <button class="btn sm" id="cm-add">+ 컴포넌트</button><button class="btn primary right" id="cm-all" ${unmade.length ? "" : "disabled"}>안 만든 것 전부 AI 명령</button></div>
      ${list.length ? `<table class="tbl"><tr><th>컴포넌트</th><th>변형</th><th>쓰는 화면</th><th>근거 (이미지 · 피그마)</th><th>상태</th><th></th></tr>${list.map((c) => `<tr>
        <td><b>${esc(c.name)}</b><div class="faint small mono">${esc(c.code)} ${c.made && typeof vsLink === "function" ? vsLink(c.code, "열기") : ""}</div>${c.note && c.note !== "-" ? `<div class="faint small">${esc(c.note)}</div>` : ""}</td>
        <td class="small">${esc(c.variants)}</td><td class="small">${esc(c.screens)}</td>
        <td class="small">${(c.assets || []).map((x) => `<a href="/api/design/asset-file?path=${encodeURIComponent(x)}" target="_blank" rel="noopener"><img src="/api/design/asset-file?path=${encodeURIComponent(x)}" style="height:28px;vertical-align:middle;border:1px solid var(--line);border-radius:4px"></a>`).join(" ")}
          ${c.figma ? `<a href="${esc(c.figma)}" target="_blank" rel="noopener">피그마</a>` : ""}${!(c.assets || []).length && !c.figma ? '<span class="faint">없음 (말로만)</span>' : ""}</td>
        <td>${c.made ? '<span class="pill done">만듦</span>' : '<span class="pill todo">아직</span>'}</td>
        <td class="row" style="gap:4px">${c.made ? "" : `<button class="btn sm primary" data-cp="${esc(c.file_name)}">AI 명령</button>`}
          <button class="btn sm" data-ed="${esc(c.file_name)}">고치기</button><button class="btn sm ghost danger" data-del="${esc(c.meta)}">×</button></td></tr>`).join("")}</table>`
        : `<div class="empty">아직 컴포넌트가 없어요. '버튼·이미지'에서 '→ 컴포넌트로'를 누르거나 직접 추가하세요</div>`}`;
    const edit = (c = {}) => {
      const m = modal(`<h2>${c.file_name ? "컴포넌트 고치기" : "컴포넌트 추가"}</h2>
        <div class="row"><label class="f" style="flex:1">이름<input id="ce-name" value="${esc(c.name || "")}" placeholder="하단 탭 바"></label>
          <label class="f" style="flex:1">파일 이름 (영문, 비우면 자동)<input id="ce-file" value="${esc(c.file_name || "")}" ${c.file_name ? "disabled" : ""} placeholder="BottomTabBar"></label></div>
        <label class="f">변형(상태)<input id="ce-var" value="${esc(c.variants || "")}" placeholder="활성 · 비활성"></label>
        <label class="f">쓰는 화면<input id="ce-scr" value="${esc(c.screens || "")}" placeholder="HOME-01, CART-01"></label>
        <label class="f">피그마 노드 링크<input id="ce-figma" value="${esc(c.figma || "")}"></label>
        <label class="f">메모<input id="ce-note" value="${esc(c.note || "")}"></label>
        <div class="row"><button class="btn primary right" id="ce-save">저장</button></div>`);
      $("#ce-save", m).onclick = async () => {
        const body = { ...c, name: $("#ce-name", m).value.trim(), file_name: c.file_name || $("#ce-file", m).value.trim(), variants: $("#ce-var", m).value,
          screens: $("#ce-scr", m).value, figma: $("#ce-figma", m).value.trim(), note: $("#ce-note", m).value };
        if (await guard(() => api("/api/design/components", { method: "POST", body }), "저장했어요")) { m.remove(); this.render(box); }
      };
    };
    $("#cm-add", box).onclick = () => edit();
    $("#cm-all", box).onclick = () => componentPromptModal(null);
    $$("[data-cp]", box).forEach((b) => (b.onclick = () => componentPromptModal([b.dataset.cp])));
    $$("[data-ed]", box).forEach((b) => (b.onclick = () => edit(list.find((c) => c.file_name === b.dataset.ed))));
    $$("[data-del]", box).forEach((b) => (b.onclick = async () => { if (confirm("이 컴포넌트 기록을 지울까요? (코드 파일은 그대로)") && await guard(() => api("/api/design/components/delete", { method: "POST", body: { meta: b.dataset.del } }))) this.render(box); }));
  },
};
