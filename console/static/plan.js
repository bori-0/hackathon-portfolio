/* 기획 도구 — 요구사항정의서 · 기능정의서 · AI 기능 명세 · IA(정보구조도) · 핵심 플로우 · 엑셀 가져오기.
 * 형식은 팀 작업 시트(미션 5·6)와 같다. 저장: docs/spec/*.json + 읽기용 *.md (AI가 읽음)
 */
"use strict";

const PRIO_CLS = { Must: "done", Should: "partial", Could: "todo", "Won't": "skip" };

function specWarnings(c) {
  const w = [];
  if (c.must_without_feature.length) w.push(`기능에 연결되지 않은 Must 기능 요구사항: <b>${c.must_without_feature.join(", ")}</b>`);
  if (c.must_features_without_screen.length) w.push(`IA 화면에 없는 Must 기능: <b>${c.must_features_without_screen.join(", ")}</b>`);
  if (c.unknown_features.length) w.push(`IA에 적혔는데 기능정의서에 없는 기능 ID: <b>${c.unknown_features.join(", ")}</b>`);
  if (c.screens_without_feature.length) w.push(`관련 기능이 비어 있는 화면: ${c.screens_without_feature.join(", ")}`);
  if ((c.tabs_without_screen || []).length) w.push(`화면이 없는 탭: <b>${c.tabs_without_screen.map(esc).join(", ")}</b> — 메뉴 구조에 그 탭의 화면 줄(화면 ID)을 넣어야 디자인·프론트 화면 목록에 생겨요`);
  if (!c.flow_ok) w.push("핵심 플로우(화면 순서)가 아직 없어요");
  return w;
}

function specSummary(c) {
  return `<div class="row" style="margin-bottom:10px">${[["요구사항", c.req_count], ["Must", c.must_count], ["기능", c.feature_count], ["탭", c.tab_count], ["화면", c.screen_count]]
    .map(([k, v]) => `<span class="pill ${v ? "done" : "todo"}">${k} ${v}</span>`).join("")}
    <button class="btn sm right" data-act="xlsx-import">엑셀(팀 작업 시트) 가져오기</button></div>
    ${specWarnings(c).length ? `<div class="banner warn"><ul class="warn-list" style="margin:0;padding-left:18px">${specWarnings(c).map((x) => `<li>${x}</li>`).join("")}</ul></div>` : `<div class="banner info">✔ 요구사항 → 기능 → 화면이 모두 이어져 있어요</div>`}`;
}

// ---- 요구사항 · 기능정의서
TOOLS["plan.spec"] = {
  label: "요구사항·기능정의서",
  async render(box) {
    const d = await api("/api/spec");
    let reqs = d.requirements.length ? d.requirements : [{ id: "", kind: "사용자", name: "", desc: "", priority: "Must", source: "" }];
    let feats = d.features.features.length ? d.features.features : [{ id: "", name: "", desc: "", reqs: "", ai_fail: "" }];
    const ai = d.features.ai || {};
    const opt = (list, v) => list.map((x) => `<option ${x === v ? "selected" : ""}>${esc(x)}</option>`).join("");
    const reqRow = (r, i) => `<tr data-r="${i}"><td style="width:74px"><input data-k="id" value="${esc(r.id)}" placeholder="자동"></td>
      <td style="width:92px"><select data-k="kind">${opt(d.kinds, r.kind)}</select></td><td style="width:18%"><input data-k="name" value="${esc(r.name)}"></td>
      <td><textarea data-k="desc" rows="1" placeholder="[사용자]로서, 나는 [원하는 것]을 하고 싶다. 그래서 [얻는 것].">${esc(r.desc)}</textarea></td>
      <td style="width:92px"><select data-k="priority" class="pill ${PRIO_CLS[r.priority] || ""}">${opt(d.prios, r.priority)}</select></td>
      <td style="width:16%"><input data-k="source" value="${esc(r.source)}" placeholder="인터뷰·인사이트"></td><td><button class="btn sm ghost danger" data-rm>×</button></td></tr>`;
    const featRow = (f, i) => `<tr data-f="${i}"><td style="width:70px"><input data-k="id" value="${esc(f.id)}" placeholder="자동"></td>
      <td style="width:16%"><input data-k="name" value="${esc(f.name)}"></td><td><textarea data-k="desc" rows="1" placeholder="정책은 숫자·조건으로, 예외는 빠짐없이">${esc(f.desc)}</textarea></td>
      <td style="width:14%"><input data-k="reqs" value="${esc(f.reqs)}" placeholder="R-01, N-02"></td>
      <td style="width:20%"><input data-k="ai_fail" value="${esc(f.ai_fail)}" placeholder="AI 기능이면: 실패하면?"></td><td><button class="btn sm ghost danger" data-rm>×</button></td></tr>`;
    box.innerHTML = specSummary(d.check) + `
      <div class="card-h"><h3>요구사항정의서</h3><span class="faint small">사용자·비즈니스 스토리 → 기능·비기능 요구사항. Won't도 지우지 않아요</span>
        <button class="btn sm right" id="rq-copy">AI로 채우기 명령</button></div>
      <div class="scroll"><table class="tbl sheet"><tr><th>ID</th><th>구분</th><th>요구사항명</th><th>요구사항 설명</th><th>중요도</th><th>출처</th><th></th></tr>
        <tbody id="rq">${reqs.map(reqRow).join("")}</tbody></table></div>
      <div class="row" style="margin:6px 0 18px"><button class="btn sm" id="rq-add">+ 요구사항</button><button class="btn primary right" id="rq-save">요구사항 저장</button></div>
      <div class="card-h"><h3>기능정의서</h3><span class="faint small">Must 요구사항을 기능 단위로. 화면은 IA에서 연결해요</span>
        <button class="btn sm right" id="ft-draft" title="기능에 연결 안 된 Must 기능 요구사항마다 기능 줄을 만들어요">Must로 기능 초안</button></div>
      <div class="scroll"><table class="tbl sheet"><tr><th>기능 ID</th><th>기능 이름</th><th>기능 설명</th><th>관련 요구사항</th><th>AI 실패하면?</th><th></th></tr>
        <tbody id="ft">${feats.map(featRow).join("")}</tbody></table></div>
      <div class="row" style="margin-top:6px"><button class="btn sm" id="ft-add">+ 기능</button></div>
      <h3 style="margin:16px 0 6px">AI 기능 명세 (핵심 AI 기능 1개)</h3>
      <table class="tbl sheet">${[["input", "넣는 것 (입력)"], ["output", "나오는 것 (출력)"], ["wait", "기다리는 시간"], ["fail", "실패하면"], ["fix", "사용자가 고칠 수 있나"]]
        .map(([k, l]) => `<tr><th style="width:160px">${l}</th><td><input data-ai="${k}" value="${esc(ai[k] || "")}"></td></tr>`).join("")}</table>
      <div class="row" style="margin-top:8px"><span class="faint small">저장 위치: docs/spec/requirements.(json|md), features.(json|md)</span><button class="btn primary right" id="ft-save">기능정의서 저장</button></div>`;
    const readRows = (sel, keys) => $$(sel, box).map((tr) => Object.fromEntries(keys.map((k) => [k, $(`[data-k="${k}"]`, tr).value])));
    const RK = ["id", "kind", "name", "desc", "priority", "source"], FK = ["id", "name", "desc", "reqs", "ai_fail"];
    const bindRm = () => $$("[data-rm]", box).forEach((b) => (b.onclick = () => b.closest("tr").remove()));
    bindRm();
    $$('select[data-k="priority"]', box).forEach((s) => (s.onchange = () => (s.className = "pill " + (PRIO_CLS[s.value] || ""))));
    $("#rq-add", box).onclick = () => { $("#rq", box).insertAdjacentHTML("beforeend", reqRow({ kind: "기능", priority: "Should" }, Date.now())); bindRm(); };
    $("#ft-add", box).onclick = () => { $("#ft", box).insertAdjacentHTML("beforeend", featRow({}, Date.now())); bindRm(); };
    $("#rq-save", box).onclick = async () => { if (await guard(() => api("/api/spec/requirements", { method: "POST", body: { rows: readRows("#rq tr", RK) } }), "요구사항을 저장했어요")) this.render(box); };
    const saveFeats = async () => guard(() => api("/api/spec/features", { method: "POST", body: { features: readRows("#ft tr", FK),
      ai: Object.fromEntries($$("[data-ai]", box).map((x) => [x.dataset.ai, x.value])) } }), "기능정의서를 저장했어요");
    $("#ft-save", box).onclick = async () => { if (await saveFeats()) this.render(box); };
    $("#ft-draft", box).onclick = async () => {
      const cur = readRows("#ft tr", FK).filter((f) => f.name || f.desc);
      const linked = new Set(cur.flatMap((f) => (f.reqs.match(/[A-Z]{1,5}-\d+/g) || [])));
      const add = readRows("#rq tr", RK).filter((r) => r.priority === "Must" && r.kind === "기능" && r.id && !linked.has(r.id))
        .map((r) => ({ id: "", name: r.name, desc: r.desc, reqs: r.id, ai_fail: "" }));
      if (!add.length) return toast("기능에 연결 안 된 Must 기능 요구사항이 없어요");
      $("#ft", box).innerHTML = [...cur, ...add].map(featRow).join(""); bindRm();
      toast(`${add.length}개 초안을 넣었어요. 설명을 다듬고 저장하세요`);
    };
    $("#rq-copy", box).onclick = () => copy(`docs/plan.md(기획안)과 지금 docs/spec/requirements.md를 읽고, 팀 작업 시트 형식의 요구사항정의서를 채워 줘.
- 구분: 사용자(C-), 비즈니스(B-), 기능(R-), 비기능(N-)
- 사용자·비즈니스 설명은 "[누구]로서, 나는 [원하는 것]을 하고 싶다. 그래서 [얻는 것]." 형식
- 기능·비기능은 숫자·조건으로 (예: 3초 안에, 2km 반경)
- 중요도 MoSCoW (Must는 시연에 꼭 필요한 것만), 출처는 인터뷰·인사이트·가설
- 결과는 docs/spec/requirements.json에 [{id, kind, name, desc, priority, source}] 배열로 써 줘 (편집툴이 이 파일을 읽어요)`, "AI 명령을 복사했어요");
  },
};

// ---- IA (정보구조도)
TOOLS["plan.ia"] = {
  label: "IA(정보구조도)",
  async render(box) {
    const d = await api("/api/spec");
    const ia = d.ia;
    let tabs = ia.tabs.length ? ia.tabs : [{ id: "탭 1", name: "홈", does: "", center: false }];
    let menu = ia.menu.length ? ia.menu : [{ tab: tabs[0].name, d1: tabs[0].name, d2: "", d3: "", screen_id: "HOME-01", screen_name: "홈", desc: "", features: "" }];
    const featNames = Object.fromEntries(d.features.features.map((f) => [f.id, f.name]));
    const tabRow = (t, i) => `<tr data-t="${i}"><td style="width:70px"><input data-k="id" value="${esc(t.id)}"></td><td style="width:18%"><input data-k="name" value="${esc(t.name)}"></td>
      <td><input data-k="does" value="${esc(t.does)}"></td><td style="width:70px;text-align:center"><input type="checkbox" data-k="center" ${t.center ? "checked" : ""} title="가운데 강조 버튼"></td>
      <td><button class="btn sm ghost danger" data-rm>×</button></td></tr>`;
    const menuRow = (m, i) => `<tr data-m="${i}"><td style="width:11%"><select data-k="tab">${tabs.map((t) => `<option ${t.name === m.tab ? "selected" : ""}>${esc(t.name)}</option>`).join("")}<option ${!tabs.some((t) => t.name === m.tab) && m.tab ? "selected" : ""} value="${esc(m.tab || "")}">${esc(m.tab && !tabs.some((t) => t.name === m.tab) ? m.tab : "(탭 밖)")}</option></select></td>
      <td style="width:11%"><input data-k="d2" value="${esc(m.d2)}" placeholder="2 depth"></td><td style="width:10%"><input data-k="d3" value="${esc(m.d3)}" placeholder="3 depth"></td>
      <td style="width:9%"><input data-k="screen_id" value="${esc(m.screen_id)}" placeholder="HOME-01"></td><td style="width:13%"><input data-k="screen_name" value="${esc(m.screen_name)}"></td>
      <td><input data-k="desc" value="${esc(m.desc)}"></td><td style="width:11%"><input data-k="features" value="${esc(m.features)}" placeholder="F-01, F-02" title="${esc((m.features.match(/F-\d+/g) || []).map((x) => `${x} ${featNames[x] || "(없음)"}`).join("\n"))}"></td>
      <td><button class="btn sm ghost danger" data-rm>×</button></td></tr>`;
    const tree = () => {
      const groups = {};
      menu.forEach((m) => (groups[m.tab || "(탭 밖)"] ||= []).push(m));
      return `<div class="ia-tree"><ul>${Object.entries(groups).map(([t, ms]) => `<li><span class="tab-node">${esc(t)}</span><ul>${ms.map((m) =>
        `<li>${esc(m.d2 || m.screen_name)}${m.d3 ? ` › ${esc(m.d3)}` : ""} <code>${esc(m.screen_id)}</code> <span class="faint small">${esc((m.features || "").replace(/\s/g, ""))}</span></li>`).join("")}</ul></li>`).join("")}</ul></div>`;
    };
    box.innerHTML = specSummary(d.check) + `
      <div class="grid" style="grid-template-columns:1fr 300px;align-items:start">
        <div>
          <h3 style="margin-bottom:6px">주요 메뉴 (하단 탭바 · 상단 바)</h3>
          <table class="tbl sheet"><tr><th>탭</th><th>탭 이름</th><th>이 탭에서 하는 일</th><th>가운데</th><th></th></tr><tbody id="ia-tabs">${tabs.map(tabRow).join("")}</tbody></table>
          <div class="row" style="margin:6px 0 4px"><button class="btn sm" id="ia-tab-add">+ 탭</button></div>
          <table class="tbl sheet"><tr><th style="width:18%">그 밖의 요소</th><th>이름</th><th>하는 일</th></tr><tbody id="ia-extras">${(ia.extras.length ? ia.extras : [{ label: "상단 바", name: "", does: "" }]).map((e, i) => `<tr data-e="${i}">
            <td><input data-k="label" value="${esc(e.label)}"></td><td><input data-k="name" value="${esc(e.name)}"></td><td><input data-k="does" value="${esc(e.does)}"></td></tr>`).join("")}</tbody></table>
        </div>
        <div><h4>탭바 미리보기</h4><div class="phone-tabbar" style="margin:6px 0 14px">${tabs.map((t) => `<div class="${t.center ? "center" : ""}">${esc(t.name)}</div>`).join("")}</div>
          <h4>구조도</h4><div class="card" style="max-height:340px;overflow:auto;padding:10px">${tree()}</div></div>
      </div>
      <h3 style="margin:16px 0 6px">메뉴 구조 · 화면 목록</h3>
      <div class="scroll"><table class="tbl sheet"><tr><th>1 depth (탭)</th><th>2 depth</th><th>3 depth</th><th>화면 ID</th><th>화면 이름</th><th>설명</th><th>관련 기능</th><th></th></tr>
        <tbody id="ia-menu">${menu.map(menuRow).join("")}</tbody></table></div>
      <div class="row" style="margin-top:6px"><button class="btn sm" id="ia-menu-add">+ 화면</button></div>
      <h3 style="margin:16px 0 6px">핵심 플로우</h3>
      <table class="tbl sheet">${[["task", "과업"], ["order", "화면 순서 (→로 연결)"], ["ai_fail", "AI가 실패하면"]].map(([k, l]) => `<tr><th style="width:180px">${l}</th><td><input data-flow="${k}" value="${esc(ia.flow[k] || "")}"></td></tr>`).join("")}</table>
      <div class="row" style="margin-top:10px"><span class="faint small">저장: docs/spec/ia.(json|md) · 저장하면 디자인·프론트 화면 목록, 화면 파일, 미리보기, '화면 완성' 항목이 IA를 따라가요 (있는 파일·시안 기록은 유지)</span>
        <button class="btn primary right" id="ia-save">IA 저장 · 화면 반영</button></div>`;
    const read = () => ({
      tabs: $$("#ia-tabs tr", box).map((tr) => ({ id: $('[data-k="id"]', tr).value, name: $('[data-k="name"]', tr).value, does: $('[data-k="does"]', tr).value, center: $('[data-k="center"]', tr).checked })),
      extras: $$("#ia-extras tr", box).map((tr) => ({ label: $('[data-k="label"]', tr).value, name: $('[data-k="name"]', tr).value, does: $('[data-k="does"]', tr).value })),
      menu: $$("#ia-menu tr", box).map((tr) => { const g = (k) => $(`[data-k="${k}"]`, tr).value; return { tab: g("tab"), d1: g("tab"), d2: g("d2"), d3: g("d3"), screen_id: g("screen_id").toUpperCase(), screen_name: g("screen_name"), desc: g("desc"), features: g("features") }; }),
      flow: Object.fromEntries($$("[data-flow]", box).map((x) => [x.dataset.flow, x.value])),
    });
    const bindRm = () => $$("[data-rm]", box).forEach((b) => (b.onclick = () => b.closest("tr").remove()));
    bindRm();
    // 위 탭 표에서 방금 고친·추가한 탭 이름이 메뉴 구조의 탭 선택에 바로 나오게
    const curTabs = () => $$('#ia-tabs [data-k="name"]', box).map((x) => x.value.trim()).filter(Boolean);
    const fillTabSelect = (sel) => {
      const v = sel.value, names = curTabs();
      sel.innerHTML = [...names, ...(v && !names.includes(v) ? [v] : [])].map((n) => `<option ${n === v ? "selected" : ""}>${esc(n)}</option>`).join("");
    };
    box.addEventListener("focusin", (e) => { if (e.target.matches('#ia-menu [data-k="tab"]')) fillTabSelect(e.target); });
    box.addEventListener("mousedown", (e) => { if (e.target.matches('#ia-menu [data-k="tab"]')) fillTabSelect(e.target); });
    $("#ia-tab-add", box).onclick = () => { const n = $$("#ia-tabs tr", box).length + 1; $("#ia-tabs", box).insertAdjacentHTML("beforeend", tabRow({ id: `탭 ${n}`, name: "", does: "" }, n)); bindRm(); };
    $("#ia-menu-add", box).onclick = () => {
      // 화면이 아직 없는 탭이 있으면 그 탭으로, 아니면 마지막 줄의 탭으로
      const used = new Set($$('#ia-menu [data-k="tab"]', box).map((x) => x.value));
      const last = $$("#ia-menu tr", box).pop();
      const tab = curTabs().find((n) => !used.has(n)) || (last ? $('[data-k="tab"]', last).value : curTabs()[0]);
      $("#ia-menu", box).insertAdjacentHTML("beforeend", menuRow({ tab, d2: tab, d3: "", screen_id: "", screen_name: "", desc: "", features: "" }, Date.now()));
      fillTabSelect($('#ia-menu tr:last-child [data-k="tab"]', box)); bindRm();
    };
    $("#ia-save", box).onclick = async () => {
      const r = await guard(() => api("/api/spec/ia", { method: "POST", body: read() }));
      if (!r) return;
      await iaApplied(r.applied, "IA를 저장했어요");
      this.render(box);
    };
  },
};

/** IA 저장 뒤 화면 반영 결과를 알리고 화면 목록·체크리스트를 다시 읽는다 */
async function iaApplied(a, msg) {
  if (!a) return toast(msg + " · 화면 ID가 있는 줄이 없어 화면 목록은 그대로예요");
  await loadMeta(); await loadChecklist();
  const parts = [`화면 ${a.screens}개`];
  if (a.added.length) parts.push(`새 화면 ${a.added.length}`);
  if (a.renamed.length) parts.push(`이름 바뀜 ${a.renamed.length}`);
  if (a.hidden.length) parts.push(`IA에서 빠짐 ${a.hidden.length}`);
  toast(`${msg} → 디자인·프론트에 반영: ${parts.join(" · ")}`);
}

// ---- 엑셀(팀 작업 시트) 가져오기
async function importXlsx() {
  const m = modal(`<h2>엑셀(팀 작업 시트) 가져오기</h2>
    <p class="muted small">'M5 요구사항 정의서', 'M5 기능정의서', 'M6 IA', 'M6 화면 목록 · 핵심 플로우' 탭을 읽어요. 구글 시트는 '파일 → 다운로드 → Microsoft Excel(.xlsx)'로 받아서 올려요.</p>
    <input type="file" id="xl-file" accept=".xlsx"><div id="xl-out"></div>`, { wide: true });
  $("#xl-file", m).onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    $("#xl-out", m).innerHTML = `<div class="faint">읽는 중…</div>`;
    const data = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(f); });
    const d = await guard(() => api("/api/spec/import", { method: "POST", body: { data } }));
    if (!d) { $("#xl-out", m).innerHTML = ""; return; }
    const parts = [["requirements", `요구사항 ${d.requirements.length}개`, d.requirements.length], ["features", `기능 ${d.features.length}개 + AI 명세`, d.features.length],
      ["ia", `탭 ${d.tabs.length}개 · 화면 ${d.menu.length}개 · 핵심 플로우`, d.tabs.length + d.menu.length], ["components", `공통 컴포넌트 ${d.components.length}개`, d.components.length]];
    $("#xl-out", m).innerHTML = `<h4 style="margin-top:12px">찾은 것 — 가져올 것을 골라요 (지금 내용을 덮어써요)</h4>
      ${parts.map(([k, l, n]) => `<label class="row"><input type="checkbox" data-part="${k}" ${n ? "checked" : "disabled"}> ${esc(l)}</label>`).join("")}
      ${Object.keys(d.design || {}).length ? `<div class="faint small" style="margin-top:6px">디자인 기본값(참고): ${Object.entries(d.design).map(([k, v]) => `${esc(k)} ${esc(v)}`).join(" · ")}</div>` : ""}
      <details style="margin-top:8px"><summary class="small">미리 보기</summary><pre class="term" style="max-height:30vh">${esc(JSON.stringify({ requirements: d.requirements.slice(0, 5), features: d.features.slice(0, 5), tabs: d.tabs, menu: d.menu.slice(0, 6), flow: d.flow }, null, 2))}</pre></details>
      <div class="row" style="margin-top:10px"><button class="btn primary right" id="xl-go">가져오기</button></div>`;
    $("#xl-go", m).onclick = async () => {
      const r = await guard(() => api("/api/spec/import/apply", { method: "POST", body: { data: d, parts: $$("[data-part]:checked", m).map((x) => x.dataset.part) } }));
      if (r) { m.remove(); await iaApplied(r.applied, "가져왔어요: " + r.done.join(", ")); render(); }
    };
  };
}
document.addEventListener("click", (e) => { if (e.target.closest('[data-act="xlsx-import"]')) importXlsx(); });
