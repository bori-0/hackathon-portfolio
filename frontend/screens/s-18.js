// '양식 · 서류 작성' 화면 (S-18, /s-18) — 기록물 양식 11종. 말로 서류 쓰기(AI가 양식 제안·칸 채우기) → 확인·고치기 → 저장
// 관련 기능: F-11 · AI가 채운 칸과 기록에서 가져온 칸은 '확인필요'로 표시 (N-01). AI가 안 되면 양식을 골라 직접 입력 (N-02). 게스트는 가입 안내
// API: forms(양식·칸 목록) · form_draft(말 → 양식 제안 + 초안) · form_save(저장) · form_records(최근 저장한 기록)
// 입력: copy/s-18.json · design/screens/s-18.json · 칸 정의 원본: backend/forms_spec.py
import * as ui from "../components/ui.js";
import { latestMortality } from "./s-09.js";

// 시안(12 · S-18) 크기: 칩 36 · 가져오기 상자 패딩 16/18 · 칸 이름 13 + 확인필요 배지 · 입력 48 · 빈 필수 칸은 노란 테두리
const CSS = `
.s18 .fx-body { gap: 14px; padding-top: 4px; }
.s18 .fx-chip { min-height: 36px; font-size: 14px; font-weight: 600; flex: none; }
.s18 .fx-chip.on { font-weight: 800; }
.s18 .s18-forms { flex-wrap: nowrap; overflow-x: auto; padding-bottom: 4px; scrollbar-width: none; }
.s18 .s18-imp { background: var(--alert-pre-bg); padding: 16px 18px; border-radius: 18px; gap: 10px; font-size: 14px; font-weight: 500; }
.s18 .s18-imp .fx-btn { min-height: 44px; border-radius: 14px; font-size: 15px; }
.s18 .s18-voice { display: flex; flex-direction: column; gap: 8px; }
.s18 .s18-voice .fx-btn { min-height: 44px; border-radius: 14px; font-size: 15px; }
.s18 .s18-info { display: flex; flex-direction: column; gap: 4px; padding: 0 2px; }
.s18 .fx-label { font-size: 13px; font-weight: 500; }
.s18 .fx-label .fx-badge { min-height: 20px; font-size: 11px; padding: 0 6px; border-radius: 4px; }
.s18 .fx-field { gap: 6px; }
.s18 .fx-input-wrap input, .s18 select { min-height: 48px; font-size: 15px; padding: 0 14px; }
.s18 .fx-field.err input, .s18 .fx-field.err select { border-color: var(--caution-fg); box-shadow: 0 0 0 1px var(--caution-fg); }
.s18 .fx-field.err .fx-label { color: var(--color-text); }
.s18 .fx-help.err { color: var(--caution-fg); font-size: 12px; }
.s18 .s18-basis { font-size: 12px; color: var(--color-text-muted); line-height: 1.5; }
.s18 .s18-recent .fx-row-text small { font-size: 12px; }
.s18 #b-preview, .s18 #b-save { border-radius: 16px; }
`;
if (!document.getElementById("css-s-18")) document.head.insertAdjacentHTML("beforeend", `<style id="css-s-18">${CSS}</style>`);

const FAIL = "정리하지 못했어요";
const LEGACY = { damage: "damage_report", diag: "disease_test_request" }; // 예전 링크(kind=damage·diag)도 열리게

export default async function render(el, screen, { APIS, call, t }) {
  const p = ui.params();
  const st = {
    forms: [], key: LEGACY[p.kind] || p.form || "", f: {}, flagged: [], tried: false,
    text: p.voice || "", ai: null, busy: false, recent: [], loadErr: false,
  };
  const farmId = () => ui.currentFarm()?.id || 1;
  const form = () => st.forms.find((x) => x.form_key === st.key);

  /* ---------- 칸 그리기 ---------- */
  function fieldHtml(fd) {
    const v = st.f[fd.key];
    const flagged = st.flagged.includes(fd.key);
    const empty = fd.required && st.tried && (v == null || String(v).trim() === "" || (Array.isArray(v) && !v.length));
    const lab = `${ui.esc(fd.label)}${fd.required ? ` ${ui.esc(t("required", "(필수)"))}` : ""}${flagged ? ` <span class="fx-badge example">${ui.esc(t("needs_check", "확인필요"))}</span>` : ""}`;
    const id = `f-${fd.key}`;
    let input;
    if (fd.type === "choice" || fd.type === "bool") {
      const opts = fd.type === "bool" ? [["", t("unknown", "모름")], ["true", t("yes", "예")], ["false", t("no", "아니요")]]
        : [["", t("choose", "고르기")], ...fd.choices.map((c) => [c, c])];
      const cur = v == null ? "" : String(v);
      input = `<select id="${id}">${opts.map(([val, l]) => `<option value="${ui.esc(val)}" ${cur === val ? "selected" : ""}>${ui.esc(l)}</option>`).join("")}</select>`;
    } else if (fd.type === "tags") {
      input = ui.chips(`tags-${fd.key}`, fd.choices, Array.isArray(v) ? v : [], { multi: true });
    } else {
      const type = fd.type === "date" ? "date" : "text";
      const mode = fd.type === "int" ? 'inputmode="numeric"' : fd.type === "num" ? 'inputmode="decimal"' : "";
      input = `<input id="${id}" type="${type}" ${mode} value="${ui.esc(v ?? "")}">`;
    }
    return `<label class="fx-field ${empty ? "err" : ""}" for="${id}"><span class="fx-label">${lab}</span>
      <span class="fx-input-wrap">${input}</span>
      ${empty ? `<span class="fx-help err" role="alert">${ui.esc(t("required_empty", "비어 있는 필수 칸이에요"))}</span>` : ""}</label>`;
  }

  function read() {
    const fm = form();
    if (!fm) return;
    for (const fd of fm.fields) {
      if (fd.type === "tags") { st.f[fd.key] = [...el.querySelectorAll(`[data-chips="tags-${fd.key}"] .fx-chip.on`)].map((b) => b.dataset.value); continue; }
      const i = el.querySelector("#f-" + fd.key);
      if (!i) continue;
      const before = st.f[fd.key] == null ? "" : String(st.f[fd.key]);
      st.f[fd.key] = i.value;
      if (i.value !== before) st.flagged = st.flagged.filter((k) => k !== fd.key); // 어민이 고친 칸은 확인한 것으로 본다
    }
  }

  // 양식을 바꿀 때: 같은 이름의 칸(날짜·수조 번호 등)은 값을 이어 간다
  function switchForm(key) {
    read();
    const next = st.forms.find((x) => x.form_key === key);
    if (!next) return;
    const keep = {};
    for (const fd of next.fields) if (st.f[fd.key] != null && st.f[fd.key] !== "") keep[fd.key] = st.f[fd.key];
    st.key = key; st.f = keep; st.flagged = st.flagged.filter((k) => k in keep); st.tried = false;
    draw(); loadRecent();
  }

  /* ---------- 화면 ---------- */
  function draw() {
    const body = ui.page(el, { top: ui.topBar({ title: t("top_title", "서류 작성") }), tab: "home", cls: "s18" });
    const fm = form();
    const aiLine = st.ai ? `<p class="fx-note" style="font-size:13px">${ui.esc(t("ai_pick", "AI가 고른 양식이에요. 맞지 않으면 아래에서 바꿔 주세요."))}</p>
      ${st.ai.candidates.length ? `<div class="fx-chips soft" data-cands>${st.ai.candidates.map((k) => `<button type="button" class="fx-chip" data-value="${ui.esc(k)}">${ui.esc(t("other_form", "다른 양식"))}: ${ui.esc(st.forms.find((x) => x.form_key === k)?.name || k)}</button>`).join("")}</div>` : ""}` : "";
    // 시안(12 · S-18): 맨 위 양식 칩 → 가져오기 상자 → 칸들 → 버튼. 말로 서류 쓰기(F-11 AI)는 칩 아래 한 줄로 줄이고, 양식 설명·근거는 칸 아래로 내린다
    const chipsHtml = st.forms.length ? `<div class="fx-chips s18-forms" data-chips="form">${st.forms.map((x) => {
        const on = x.form_key === st.key;
        return `<button type="button" class="fx-chip ${on ? "on" : ""}" data-value="${ui.esc(x.form_key)}" style="${on ? "background:var(--color-text);border-color:var(--color-text)" : ""}">${ui.esc(x.name)}</button>`;
      }).join("")}</div>` : "";
    body.innerHTML = `
      ${st.loadErr ? `<div class="fx-box-note warn">${ui.esc(t("forms_fail", "양식 목록을 불러오지 못했어요."))} <button class="fx-link u" id="b-retry">${ui.esc(t("retry", "다시 시도"))}</button></div>` : ""}
      ${chipsHtml}
      <section class="s18-voice">
        <span class="fx-input-wrap"><input id="v-text" value="${ui.esc(st.text)}" placeholder="${ui.esc(t("ph_speak", "말하거나 입력하세요"))}" aria-label="${ui.esc(t("voice_title", "말로 서류 쓰기"))}">
          <button type="button" class="fx-icon-btn plain" id="b-mic" aria-label="${ui.esc(t("mic_label", "말로 입력"))}" style="position:absolute;right:6px">${ui.icon("mic")}</button></span>
        ${ui.btn(st.busy ? t("drafting", "양식을 찾는 중…") : t("draft_btn", "양식 찾고 칸 채우기"), { kind: "secondary", attrs: `id="b-draft" ${st.busy ? "disabled" : ""}` })}
        <p class="s18-basis">${ui.esc(t("voice_hint", "예: \"어제 3번 수조 광어 40마리 죽었어\" — 맞는 양식을 골라 칸을 채워 드려요"))}</p>
        ${aiLine}
      </section>
      ${fm ? `
      ${fm.official ? `<p class="fx-box-note pre" style="font-size:13px">${ui.esc(t("official_note", "공식 서식이 따로 있어요. 여기 기록은 초안이고, 제출은 공식 서식으로 해요."))}</p>` : ""}
      ${["mortality", "damage_report"].includes(fm.form_key) ? `
      <div class="fx-card tint s18-imp"><span>${ui.esc(t("import_hint", "최근 폐사 기록으로 칸을 채울 수 있어요"))}</span>
        ${ui.btn(t("import", "가져오기"), { ic: "download", attrs: 'id="b-import"' })}</div>` : ""}
      ${fm.form_key === "disease_test_request" ? `
      <div class="fx-card tint s18-imp"><span>${ui.esc(t("diag_hint", "진단 의뢰서는 폐사 기록으로 초안을 만들어요"))}</span>
        ${ui.btn(t("diag_open", "병성감정의뢰서 초안 보기"), { attrs: 'data-go="/s-33"' })}</div>
      <p class="fx-note">${ui.esc(t("diag_note", "병성감정의뢰서 공식 서식은 확인 중이에요. 병명과 약은 앱이 알려 주지 않아요."))} ${ui.needsCheck(t("needs_check2", "확인 필요"))}</p>` : ""}
      ${fm.fields.map(fieldHtml).join("")}
      ${fm.form_key === "damage_report" ? ui.btn(t("preview", "미리보기"), { attrs: 'id="b-preview"' }) : ""}
      ${ui.btn(t("save", "저장"), { kind: fm.form_key === "damage_report" ? "secondary" : "primary", attrs: 'id="b-save"' })}
      <section class="s18-info">
        <p class="s18-basis"><b>${ui.esc(fm.name)}</b> · ${ui.esc(t("when", "쓰는 때"))}: ${ui.esc(fm.when_to_use)}</p>
        <p class="s18-basis">${ui.esc(t("basis", "근거"))}: ${ui.esc(fm.basis)}</p>
      </section>
      ${st.recent.length ? `<h2 class="fx-section-title" style="font-size:13px;margin:6px 4px -6px">${ui.esc(t("recent", "최근 저장한 기록"))}</h2>
      <div class="fx-card flat s18-recent">${st.recent.slice(0, 5).map((r) => ui.row({ title: r.date || t("no_date", "날짜 없음"), sub: summary(fm, r.fields) })).join("")}</div>` : ""}` :
      (st.forms.length ? `<p class="fx-note">${ui.esc(t("pick_form", "위에서 양식을 고르거나, 말로 서류 쓰기를 해 보세요."))}</p>` : "")}`;
    ui.bind(el);
    bindAll();
  }

  function summary(fm, fields) {
    return fm.fields.filter((fd) => fields[fd.key] != null && fd.type !== "date").slice(0, 3)
      .map((fd) => `${fd.label} ${Array.isArray(fields[fd.key]) ? fields[fd.key].join("·") : fields[fd.key] === true ? t("yes", "예") : fields[fd.key] === false ? t("no", "아니요") : fields[fd.key]}`).join(" · ");
  }

  function bindAll() {
    ui.onChips(el, "form", (k) => { st.ai = null; switchForm(k); });
    el.querySelectorAll("[data-cands] .fx-chip").forEach((b) => (b.onclick = () => { switchForm(b.dataset.value); draft(b.dataset.value); }));
    el.querySelector("#b-retry")?.addEventListener("click", loadForms);
    el.querySelector("#b-draft")?.addEventListener("click", () => draft(""));
    el.querySelector("#v-text")?.addEventListener("keydown", (e) => { if (e.key === "Enter") draft(""); });
    el.querySelector("#b-mic")?.addEventListener("click", listen);
    el.querySelector("#b-import")?.addEventListener("click", importMortality);
    el.querySelector("#b-save")?.addEventListener("click", save);
    el.querySelector("#b-preview")?.addEventListener("click", () => {
      if (ui.isGuest()) return ui.guestGate(t);
      read(); st.tried = true;
      // 피해 신고서 미리보기(S-19)는 예전 칸 이름을 쓴다
      ui.go("/s-19", { kind: "damage", fields: { date: st.f.damage_date || "", tank: st.f.tank_no || "", count: st.f.damage_count ? `${ui.fmt(st.f.damage_count)}${t("unit_fish", "마리")}` : "", cause: st.f.cause || "", amount: "" }, filled: [] });
    });
  }

  /* ---------- 말로 서류 쓰기 ---------- */
  function listen() {
    if (ui.isGuest()) return ui.guestGate(t);
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const input = el.querySelector("#v-text");
    if (!SR) { ui.snackbar(t("no_speech", "이 기기에서는 말 인식을 쓸 수 없어요. 글자로 입력해 주세요")); return input?.focus(); }
    try {
      const rec = new SR();
      rec.lang = "ko-KR"; rec.interimResults = false; rec.maxAlternatives = 1;
      rec.onresult = (e) => { const text = e.results[0][0].transcript.trim(); if (text) { st.text = text; if (input) input.value = text; draft(""); } };
      rec.onerror = () => { ui.snackbar(t("mic_fail", "말을 듣지 못했어요. 글자로 입력해 주세요")); input?.focus(); };
      rec.start();
      ui.snackbar(t("listening", "듣고 있어요…"), { ms: 2000 });
    } catch { input?.focus(); }
  }

  async function draft(fixed) {
    if (ui.isGuest()) return ui.guestGate(t);
    read();
    st.text = (el.querySelector("#v-text")?.value || st.text || "").trim();
    if (!st.text) { ui.snackbar(t("say_first", "먼저 말하거나 적어 주세요")); return el.querySelector("#v-text")?.focus(); }
    st.busy = true; draw();
    let d = null;
    try {
      const { data } = await call(APIS.form_draft, { body: { text: st.text, form_key: fixed || "" } });
      d = data?.draft && typeof data.draft === "object" ? data.draft : null;
    } catch { d = null; }
    st.busy = false;
    if (!d || d === FAIL) {
      draw();
      return ui.snackbar(t("draft_fail", "양식을 찾지 못했어요. 양식을 골라 직접 입력해 주세요"));
    }
    st.key = d.form_key;
    st.f = { ...st.f, ...d.fields };
    st.flagged = Object.keys(d.fields || {});
    st.ai = { candidates: fixed ? [] : d.candidates || [] };
    st.tried = false;
    draw(); loadRecent();
    ui.snackbar(t("drafted", "칸을 채웠어요. '확인필요' 칸을 꼭 확인해 주세요"));
  }

  function importMortality() {
    if (ui.isGuest()) return ui.guestGate(t);
    read();
    const r = latestMortality();
    if (!r) return ui.snackbar(t("no_record", "가져올 폐사 기록이 없어요. 직접 입력해 주세요"));
    const tank = [r.building, r.tank].filter(Boolean).join(" · ");
    const dateKey = st.key === "damage_report" ? "damage_date" : "record_date";
    const countKey = st.key === "damage_report" ? "damage_count" : "dead_count";
    Object.assign(st.f, { [dateKey]: r.date || "", tank_no: tank, [countKey]: r.count ?? "" });
    st.flagged = [...new Set([...st.flagged, dateKey, "tank_no", countKey])];
    draw();
    ui.snackbar(t("imported", "기록에서 칸을 채웠어요. '확인필요' 칸을 확인해 주세요"));
  }

  /* ---------- 저장 ---------- */
  async function save() {
    if (ui.isGuest()) return ui.guestGate(t);
    read(); st.tried = true;
    const fm = form();
    const fields = {};
    for (const fd of fm.fields) {
      let v = st.f[fd.key];
      if (v == null || v === "" || (Array.isArray(v) && !v.length)) continue;
      if (fd.type === "bool") v = v === true || v === "true";
      fields[fd.key] = v;
    }
    if (fm.fields.some((fd) => fd.required && !(fd.key in fields))) { draw(); return ui.snackbar(t("fill_required", "필수 칸을 채워 주세요")); }
    if (st.flagged.length) {
      const ok = await ui.confirmBox({ title: t("check_title", "확인필요 칸이 남아 있어요"), body: t("check_body", "AI나 기록에서 채운 칸이 맞는지 확인했나요?"), ok: t("save_anyway", "확인했어요, 저장"), cancel: t("back_check", "다시 볼게요") });
      if (!ok) return;
    }
    try {
      await call(APIS.form_save, { body: { farm_id: farmId(), form_key: fm.form_key, fields } });
      st.flagged = []; st.tried = false; st.f = {}; st.ai = null;
      ui.snackbar(t("saved", "저장했어요"));
      await loadRecent();
    } catch (e) {
      ui.snackbar(String(e?.message || "").includes("400") ? t("save_bad", "저장하지 못했어요. 날짜·숫자 칸 모양을 확인해 주세요 (미래 날짜는 안 돼요)") : t("save_fail", "저장하지 못했어요. 다시 눌러 주세요"));
    }
  }

  /* ---------- 불러오기 ---------- */
  async function loadRecent() {
    if (!st.key || ui.isGuest()) { st.recent = []; return; }
    try {
      const { data } = await call(APIS.form_records, { query: { farm_id: String(farmId()), form_key: st.key } });
      st.recent = data?.records || [];
    } catch { st.recent = []; }
    draw();
  }

  async function loadForms() {
    st.loadErr = false;
    try {
      const { data } = await call(APIS.forms);
      st.forms = data?.forms || [];
    } catch { st.forms = []; st.loadErr = true; }
    if (!st.key && st.forms.length && !st.text) st.key = st.forms[0].form_key;
    draw();
    if (st.text && st.forms.length) draft(""); // 말하기(S-04)에서 서류 말로 넘어왔으면 바로 양식을 찾는다
    else loadRecent();
  }

  draw();
  loadForms();
}
