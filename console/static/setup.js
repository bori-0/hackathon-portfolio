/* 체크리스트 드롭다운(기획안 기본값 + 다른 선택) · 초기 세팅 연동 버튼 */
"use strict";

function choiceInline(it) {
  const c = it.choice;
  const star = (o) => (o.id === c.default ? " ★" : "");
  return `<select class="choice-sel ${c.current ? "" : "need"}" data-choice="${esc(it.id)}" title="${esc(c.label)}${c.why ? " · 기획안: " + c.why : ""}" onclick="event.stopPropagation()">
    ${c.current ? "" : `<option value="" selected>${esc(c.label)} 선택 필요</option>`}
    ${c.options.map((o) => `<option value="${esc(o.id)}" ${o.id === c.current ? "selected" : ""}>${esc(o.label)}${star(o)}</option>`).join("")}</select>`;
}

function choiceBody(it) {
  const c = it.choice;
  const cur = c.options.find((o) => o.id === c.current);
  return `<div class="choice-box"><div class="row"><b>${esc(c.label)}</b>
      ${c.selected ? `<span class="pill done">확정</span>` : c.default ? `<span class="pill partial">기획안 기본값</span>` : `<span class="pill todo">선택 필요</span>`}
      ${!c.selected && c.default ? `<button class="btn sm primary right" data-choice-ok="${esc(it.id)}" data-v="${esc(c.default)}">이대로 확정</button>` : ""}</div>
    ${c.why ? `<div class="faint small">기획안에서 이렇게 읽었어요: ${esc(c.why)}${c.default ? ` → ★ ${esc(c.options.find((o) => o.id === c.default)?.label || "")}` : ""}</div>` : ""}
    ${cur?.explain ? `<div class="small" style="margin-top:4px">${esc(cur.explain)}</div>` : ""}
    <div class="faint small">다르면 제목 옆 드롭다운에서 바꾸세요${c.affects ? " (역할 탭·기본 파일·체크리스트가 함께 바뀌어요. 바꾸기 전에 미리보기를 보여 드려요)" : ""}.</div></div>`;
}

const ACTION = {
  "files-make": ["기본 폴더·파일 만들기", "primary"], "db-url": ["DB 주소 넣기", "primary"], "db-check": ["연결 확인", ""], "db-init": ["표 만들기", ""],
  "gh-status": ["GitHub 로그인 확인", ""], "repo-create": ["비공개 저장소 만들기", "primary"], "repo-connect": ["저장소 주소 연결", "primary"],
  "first-push": ["main에 첫 기록·업로드", "primary"], "protect": ["main 보호 켜기", ""], "vscode-open": ["VS Code로 열기", "primary"],
  "share-text": ["안내 문구 복사", "primary"], "invite": ["팀원 초대", ""],
};

function actionsHTML(it) {
  const acts = (it.actions || []).filter((a) => ACTION[a]);
  if (!acts.length) return "";
  if (!S.meta.local) return `<div class="faint small">연동 버튼은 GitHub·서버 담당 노트북의 편집툴(localhost)에서 보여요.</div>`;
  return `<div><h4>연동</h4><div class="row" style="flex-wrap:wrap;gap:6px">${acts.map((a) => `<button class="btn sm ${ACTION[a][1]}" data-act-setup="${a}" data-item-id="${esc(it.id)}">${ACTION[a][0]}</button>`).join("")}</div></div>`;
}

async function afterSetup(msg) {
  if (msg) toast(msg);
  await loadChecklist();
  render();
}

async function setupPost(action, body = {}) {
  return guard(() => api(`/api/setup/${action}`, { method: "POST", body }));
}

const SETUP_RUN = {
  async "files-make"() {
    const r = await setupPost("files-make");
    if (r) { modal(`<h2>기본 폴더·파일</h2><p>새로 만든 것 ${r.made.length}개 · 새 내용으로 바꾼 뼈대 ${r.updated.length}개 · 그대로 둔 것 ${r.kept.length}개</p>
      ${r.made.length ? `<pre class="term" style="max-height:40vh">${esc(r.made.join("\n"))}</pre>` : ""}`); afterSetup(); }
  },
  async "db-url"() {
    const m = modal(`<h2>DB 주소 넣기</h2><p class="muted small">이 노트북의 <code>.env</code>에만 저장해요. 화면·이력·깃허브에 남지 않아요.</p>
      <label class="f">DATABASE_URL<input id="du" type="password" autocomplete="off" placeholder="postgresql://…"></label>
      <div class="row"><button class="btn primary right" id="du-ok">저장하고 연결 확인</button></div>`);
    $("#du-ok", m).onclick = async () => {
      const r = await setupPost("db-url", { url: $("#du", m).value });
      if (!r) return;
      m.remove();
      SETUP_RUN["db-check"]();
    };
  },
  async "db-check"() {
    const r = await api("/api/live/check-db").catch((e) => ({ ok: false, error: e.message }));
    r.ok ? toast(`DB 연결됨 · ${r.kind} · ${r.ms}ms`) : toast("DB 연결 안 됨: " + (r.error || ""), true);
    afterSetup();
  },
  async "db-init"() {
    const r = await setupPost("db-init");
    if (r) { modal(`<h2>표 만들기</h2><pre class="term" style="max-height:40vh">${esc(r.log || "완료")}</pre>`); afterSetup(); }
  },
  async "gh-status"() {
    const r = await setupPost("gh-status");
    if (!r) return;
    modal(`<h2>GitHub 상태</h2><ul class="small">
      <li>GitHub CLI(gh): ${r.gh ? "있음" : "없음 → <a href='https://cli.github.com' target='_blank' rel='noopener'>cli.github.com</a>에서 설치"}</li>
      <li>로그인: ${r.login ? esc(r.login) : "안 됨 → 터미널에서 <span class='kbd'>gh auth login</span>"}</li>
      <li>원격 저장소: ${r.origin ? `<code>${esc(r.origin)}</code>` : "아직 없음"}</li><li>지금 브랜치: <code>${esc(r.branch)}</code></li></ul>`);
  },
  async "repo-create"(it) {
    const org = it?.choice?.current === "org";
    const m = modal(`<h2>비공개 저장소 만들기</h2><p class="muted small">내 노트북의 gh 로그인으로 GitHub에 <b>비공개</b> 저장소를 만들고 origin으로 연결해요. 업로드는 다음 버튼에서.</p>
      ${org ? `<label class="f">조직(Organization) 이름<input id="rc-org" placeholder="my-team"></label>` : ""}
      <label class="f">저장소 이름<input id="rc-name" value="${esc(S.spec.name || "")}"></label>
      <div class="row"><button class="btn primary right" id="rc-ok">만들기</button></div>`);
    $("#rc-ok", m).onclick = async () => {
      const r = await setupPost("repo-create", { name: $("#rc-name", m).value, org: org ? $("#rc-org", m).value : "" });
      if (r) { m.remove(); afterSetup("저장소를 만들었어요: " + r.origin); }
    };
  },
  async "repo-connect"() {
    const m = modal(`<h2>저장소 주소 연결</h2><label class="f">GitHub 저장소 주소<input id="rp-url" placeholder="https://github.com/계정/저장소"></label>
      <div class="row"><button class="btn primary right" id="rp-ok">연결</button></div>`);
    $("#rp-ok", m).onclick = async () => { const r = await setupPost("repo-connect", { url: $("#rp-url", m).value }); if (r) { m.remove(); afterSetup("연결했어요"); } };
  },
  async "first-push"() {
    if (!confirm("지금 폴더의 기본 폴더·파일을 main에 기록하고 GitHub에 올릴까요?\n\n· GitHub에 main이 아직 없을 때만 돼요\n· .env·비밀값·큰 파일은 빠져요\n· 이후 main에는 직접 기록하지 않아요")) return;
    const r = await setupPost("first-push");
    if (r) afterSetup(`main에 올렸어요 (기록한 파일 ${r.committed}개). 이제 팀 공유!`);
  },
  async protect() {
    const r = await setupPost("protect");
    if (r) afterSetup("main 보호를 켰어요 (PR로만 합치기)");
  },
  async "vscode-open"() {
    if (typeof openUrl === "function" && typeof vsHref === "function") openUrl(vsHref(""));
  },
  async "share-text"() {
    const r = await setupPost("share-text");
    if (r) { copy(r.text, "안내 문구를 복사했어요. DB 주소는 따로 개인 메시지로!"); }
  },
  async invite() {
    const ids = (S.members || []).map((m) => m.github).filter(Boolean).join("\n");
    const m = modal(`<h2>팀원 초대</h2><p class="muted small">GitHub 아이디 한 줄에 하나. 쓰기 권한으로 초대 메일이 가요.</p>
      <textarea id="iv-ids" rows="5" style="width:100%">${esc(ids)}</textarea><div class="row"><button class="btn primary right" id="iv-ok">초대 보내기</button></div>`);
    $("#iv-ok", m).onclick = async () => {
      const users = $("#iv-ids", m).value.split(/\s+/).filter(Boolean);
      if (!users.length || !confirm(`${users.length}명에게 저장소 초대를 보낼까요?\n${users.join(", ")}`)) return;
      const r = await setupPost("invite", { users });
      if (r) { m.remove(); modal(`<h2>초대 결과</h2><p>보냄: ${esc(r.invited.join(", ") || "없음")}</p>${r.failed.length ? `<p class="bad-t small">${esc(r.failed.join(" / "))}</p>` : ""}`); afterSetup(); }
    };
  },
};

async function chooseOption(itemId, option) {
  const it = S.checklist.items.find((i) => i.id === itemId);
  if (!it) return;
  if (it.choice.affects) {
    const pv = await guard(() => api("/api/checklist/choice", { method: "POST", body: { item_id: itemId, option } }));
    if (!pv) return render();
    const p = pv.preview;
    const lab = (id) => it.choice.options.find((o) => o.id === id)?.label || id;
    const m = modal(`<h2>프로젝트 유형: ${esc(lab(pv.from))} → ${esc(lab(pv.to))}</h2>
      <p>역할 탭: <b>${esc(p.roles.join(" / "))}</b> · 체크리스트 ${p.checklist}개</p>
      <p class="small">새로 만들 파일 <b>${p.made.filter((x) => x !== "project.json").length}</b>개 · 새 유형으로 바꿀 뼈대 <b>${p.updated.length}</b>개 (아무도 안 고친 파일만) · 그대로 둘 파일 ${p.kept.length}개</p>
      <details class="small"><summary>파일 목록</summary><pre class="term" style="max-height:35vh">${esc([...p.made.map((x) => "+ " + x), ...p.updated.map((x) => "~ " + x)].join("\n"))}</pre></details>
      <p class="faint small">사람이 고친 파일은 바꾸지 않아요. 새 유형 모양으로 고치고 싶으면 다음에 'Claude Code에 붙여넣기'로 요청하세요.</p>
      <div class="row"><button class="btn right" id="tc-no">취소</button><button class="btn primary" id="tc-ok">이 유형으로 바꾸기</button></div>`, { wide: true });
    $("#tc-no", m).onclick = () => { m.remove(); render(); };
    $("#tc-ok", m).onclick = async () => {
      const r = await guard(() => api("/api/checklist/choice", { method: "POST", body: { item_id: itemId, option, confirm: true } }));
      if (!r) return;
      m.remove();
      await loadMeta(); await loadChecklist(); render();
      toast(`${lab(pv.to)}(으)로 바꿨어요 · 새 파일 ${r.applied.made.length} · 바뀐 뼈대 ${r.applied.updated.length}`);
    };
    return;
  }
  if (await guard(() => api("/api/checklist/choice", { method: "POST", body: { item_id: itemId, option } }), "선택했어요")) {
    await loadChecklist(); render();
  }
}

document.addEventListener("change", (e) => {
  const sel = e.target.closest("select[data-choice]");
  if (sel && sel.value) chooseOption(sel.dataset.choice, sel.value);
});
document.addEventListener("click", (e) => {
  const ok = e.target.closest("[data-choice-ok]");
  if (ok) return chooseOption(ok.dataset.choiceOk, ok.dataset.v);
  const b = e.target.closest("[data-act-setup]");
  if (b) {
    const it = S.checklist.items.find((i) => i.id === b.dataset.itemId);
    SETUP_RUN[b.dataset.actSetup]?.(it);
  }
});

// ------------------------------------------------------------------ 설정 탭: GitHub·서버 담당 고르기
(function hookSettings() {
  const orig = renderSettings;
  renderSettings = async function (main) {
    await orig(main);
    const grid = $(".grid", main);
    if (!grid) return;
    const sec = document.createElement("section");
    sec.className = "card c12";
    const names = (S.members || []).map((m) => m.name);
    sec.innerHTML = `<div class="card-h"><h2>GitHub·서버 담당</h2><span class="muted small">초기 세팅(DB·GitHub·VS Code)을 하고, main 편집과 PR 병합 버튼을 가져요</span></div>
      <div class="row"><select id="lead-sel"><option value="">— 아직 안 정함 —</option>${names.map((n) => `<option ${n === S.spec.lead ? "selected" : ""}>${esc(n)}</option>`).join("")}</select>
        <span class="faint small">${S.spec.lead ? `지금: <b>${esc(S.spec.lead)}</b>${isLead() ? " (나)" : ""}` : ""}</span></div>
      <p class="faint small" style="margin-top:6px">작업자 고르기 기준이라 비밀번호 같은 잠금은 아니에요. 진짜 보호는 GitHub의 main 보호 규칙(초기 세팅 'main 보호 켜기')이에요.
        다른 팀원은 PR까지 원클릭으로 만들고, 병합은 이 담당이 깃허브 탭에서 눌러요.</p>`;
    grid.prepend(sec);
    $("#lead-sel", sec).onchange = async (e) => {
      if (await guard(() => api("/api/team/lead", { method: "POST", body: { name: e.target.value } }), e.target.value ? `${e.target.value}님이 GitHub·서버 담당이에요` : "담당을 비웠어요")) {
        await loadMeta(); await loadChecklist(); render();
      }
    };
  };
})();
