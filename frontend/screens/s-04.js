// '말하기 (듣고 있어요)' 화면 (S-04, /s-04) — 화면 열기, 할 일 체크, 폐사 기록을 말로 한다. 게스트는 가입 안내 시트, 마이크 거부는 직접 입력 안내
// 관련 기능: F-04 · 시안: 09 말로 기록하기 (듣고 있어요 · 할 일 체크 완료 · 질문 답변), 16 권한 거부 · 마이크
// 입력: copy/s-04.json · components/ui.js · design/screens/s-04.json
import * as ui from "../components/ui.js";

const FAIL = "정리하지 못했어요";

// API가 꺼져 있을 때 시연이 멈추지 않게 쓰는 아주 작은 규칙 (숫자·날짜는 문장에 있는 것만 쓴다)
// 말한 문장에서 '○마리'의 숫자를 코드가 읽는다 — "30마리"·"서른 마리"·"마흔두 마리"·"삼십 마리"·"천이백 마리"
// 문장에 없으면 null (지어내지 않음 → S-06이 '확인 필요'로 보여 줌)
const NATIVE_TENS = { 열: 10, 스물: 20, 스무: 20, 서른: 30, 마흔: 40, 쉰: 50, 예순: 60, 일흔: 70, 여든: 80, 아흔: 90 };
const NATIVE_ONES = { 한: 1, 하나: 1, 두: 2, 둘: 2, 세: 3, 셋: 3, 석: 3, 네: 4, 넷: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9 };
const SINO = { 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 륙: 6, 칠: 7, 팔: 8, 구: 9 };
const SINO_UNIT = { 십: 10, 백: 100, 천: 1000 };
function nativeNum(w) {
  let n = 0, rest = w;
  for (const [k, v] of Object.entries(NATIVE_TENS)) if (rest.startsWith(k)) { n = v; rest = rest.slice(k.length); break; }
  if (rest) { if (!(rest in NATIVE_ONES)) return null; n += NATIVE_ONES[rest]; }
  return n || null;
}
function sinoNum(w) {
  let total = 0, digit = 0;
  for (const ch of w) {
    if (ch in SINO) { if (digit) return null; digit = SINO[ch]; }
    else if (ch in SINO_UNIT) { total += (digit || 1) * SINO_UNIT[ch]; digit = 0; }
    else if (ch === "만") { total = (total + digit || 1) * 10000; digit = 0; }
    else return null;
  }
  return total + digit || null;
}
function countFrom(text = "") {
  const m = text.match(/(\d[\d,]*|[가-힣]+(?:\s[가-힣]+)?)\s*마리/);
  if (!m) return null;
  if (/^\d/.test(m[1])) return Number(m[1].replace(/,/g, ""));
  const word = m[1].replace(/\s/g, "");
  // '광어서른' 처럼 앞말이 붙어 있으면 뒤에서부터 가장 긴 숫자말을 찾는다
  for (let i = 0; i < word.length; i++) { const w = word.slice(i); const v = nativeNum(w) ?? sinoNum(w); if (v) return v; }
  return null;
}

function localDraft(text) {
  if (/(폐사|죽)/.test(text)) {
    return { record_date: /어제/.test(text) ? null : ui.today(), kind: "폐사", fish_count: countFrom(text), content: text };
  }
  if (/(사료|산소|차광|점검|체크)/.test(text)) return { record_date: ui.today(), kind: "할 일", fish_count: null, content: text };
  return null;
}
// 시안(09 말로 기록하기 · 16 권한 거부) 크기와 모양 — 이 화면 안에서만 쓴다
const CSS = `
.s04 .fx-body { gap: 12px; }
.s04-ring { align-self: center; position: relative; width: 184px; height: 184px; margin-top: 36px; border-radius: 50%; background: color-mix(in srgb, var(--color-tint) 55%, var(--color-bg)); display: flex; align-items: center; justify-content: center; }
.s04-ring::before { content: ""; position: absolute; inset: 19px; border-radius: 50%; background: var(--color-tint); }
.s04-ring .m { position: relative; width: 104px; height: 104px; border-radius: 50%; background: var(--color-primary); color: var(--color-bg); display: flex; align-items: center; justify-content: center; }
@media (prefers-reduced-motion: no-preference) { .s04-ring::before { animation: s04p 1.6s ease-in-out infinite; } }
@keyframes s04p { 50% { transform: scale(1.06); } }
.s04-hd { text-align: center; display: flex; flex-direction: column; gap: 4px; }
.s04-hd h2 { font-size: 22px; font-weight: 800; line-height: 1.35; }
.s04-hd p { font-size: 13px; color: var(--color-text-muted); line-height: 1.5; word-break: keep-all; }
.s04-ph { margin-top: 64px; padding: 16px 20px 6px; gap: 0; border-radius: 22px; }
.s04-ph .hd { display: flex; justify-content: space-between; align-items: baseline; padding-bottom: 8px; border-bottom: 1px solid var(--color-border); }
.s04-ph .hd b { font-size: 14px; font-weight: 800; }
.s04-ph .hd span { font-size: 11px; color: var(--color-text-muted); }
.s04-ph button { width: 100%; display: flex; align-items: center; gap: 12px; min-height: 53px; border: 0; background: none; font: inherit; color: var(--color-text); text-align: left; cursor: pointer; padding: 0; }
.s04-ph button + button { border-top: 1px solid var(--color-border); }
.s04-ph .ic { flex: none; width: 34px; height: 34px; border-radius: 10px; background: var(--color-tint); display: flex; align-items: center; justify-content: center; }
.s04-ph .tx { flex: 1; font-size: 14px; font-weight: 500; }
.s04-ph .fx-badge { font-size: 11px; min-height: 20px; padding: 0 7px; color: var(--color-text); font-weight: 800; }
.s04-cancel { align-self: center; border: 0; background: none; font: inherit; font-size: 14px; font-weight: 800; color: var(--color-text); min-height: 44px; padding: 0 16px; cursor: pointer; margin-top: 8px; }
.s04-done { display: flex; flex-direction: column; align-items: center; gap: 0; margin-top: 108px; text-align: center; }
.s04-done q { font-size: 12px; color: var(--color-text-muted); }
.s04-done .ok { width: 106px; height: 106px; border-radius: 50%; border: 1px solid var(--color-border); display: flex; align-items: center; justify-content: center; color: var(--color-text); margin: 14px 0 16px; }
.s04-done h2 { font-size: 22px; font-weight: 800; line-height: 1.4; }
.s04-kv { margin-top: auto; padding: 6px 20px; gap: 0; border-radius: 22px; }
.s04-kv .fx-kv { padding: 14px 0; font-size: 13px; align-items: center; }
.s04-kv .fx-kv > span:last-child { font-size: 14px; font-weight: 800; }
.s04-kv .fx-badge { font-size: 11px; min-height: 22px; }
.s04 .s04-act .fx-btn, .s04 .s04-btns .fx-btn { border-radius: var(--radius-pill); }
.s04 .s04-btns .fx-btn { min-height: 48px; font-size: 15px; font-weight: 800; }
.s04 .s04-btns { margin-top: -4px; }
.s04-ans-q { display: flex; flex-direction: column; gap: 2px; margin: 8px 0 4px; }
.s04-ans-q span { font-size: 12px; color: var(--color-text-muted); }
.s04-ans-q h2 { font-size: 20px; font-weight: 800; }
.s04-ans { padding: 18px 20px 12px; gap: 0; border-radius: 22px; }
.s04-ans .hd { display: flex; justify-content: space-between; align-items: center; }
.s04-ans .hd b { font-size: 13px; font-weight: 800; color: var(--color-primary); }
.s04-ans .fx-badge { font-size: 11px; min-height: 20px; padding: 0 7px; color: var(--color-text); }
.s04-ans .tp { font-size: 44px; font-weight: 800; line-height: 1.2; letter-spacing: -1px; margin-top: 4px; }
.s04-ans .src { font-size: 12px; color: var(--color-text-muted); }
.s04-ans .fx-box-note { font-size: 13px; padding: 8px 12px; border-radius: 10px; margin: 8px 0 6px; }
.s04-ans .fx-kv { font-size: 13px; padding: 8px 0 4px; border-top: 1px solid var(--color-border); }
.s04-ans .fx-kv > span:first-child { color: var(--color-text); }
.s04-ans .fx-kv > span:last-child { font-weight: 800; }
.s04-ans-note { font-size: 11px; color: var(--color-text-muted); letter-spacing: -0.3px; }
.s04-den { display: flex; flex-direction: column; align-items: center; gap: 0; margin-top: 36px; text-align: center; }
.s04-den .ic { width: 96px; height: 96px; border-radius: 50%; background: var(--alert-adv-bg); color: var(--alert-adv-fg); display: flex; align-items: center; justify-content: center; margin-bottom: 24px; }
.s04-den h2 { font-size: 22px; font-weight: 800; }
.s04-den p { font-size: 14px; color: var(--color-text-muted); line-height: 1.7; max-width: 210px; word-break: keep-all; margin-top: 6px; }
.s04-how { padding: 16px 16px; gap: 4px; border-radius: 22px; margin-top: 8px; }
.s04-how b { font-size: 14px; font-weight: 800; }
.s04-how p { font-size: 13px; color: var(--color-text-muted); }
.s04-open { display: flex; flex-direction: column; align-items: center; gap: 6px; text-align: center; }
.s04-open q { font-size: 12px; color: var(--color-primary); }
.s04-open h2 { font-size: 20px; font-weight: 800; }
.s04-open p { font-size: 13px; color: var(--color-text-muted); line-height: 1.5; word-break: keep-all; }
.fx-dim .s04-open + .fx-modal-btns .fx-btn { border-radius: var(--radius-pill); }
.s04 .fx-bottom .fx-btn { border-radius: var(--radius-pill); min-height: 54px; }
.s04 .fx-bottom .fx-btn.secondary { border-color: var(--color-border-strong); }
`;
if (!document.getElementById("css-s-04")) document.head.insertAdjacentHTML("beforeend", `<style id="css-s-04">${CSS}</style>`);
// 시안 아이콘 중 공통 아이콘에 없는 것 (사료 포대 · 광어 · 마이크 끔) — 선 1.9px, 24 viewBox
const svg = (d, size = 18) => `<svg class="ico" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICO = {
  sack: '<path d="M9 4h6l-1 3h-4z"/><path d="M10 7c-3 2-5 5-5 9a4 4 0 0 0 4 4h6a4 4 0 0 0 4-4c0-4-2-7-5-9"/>',
  flat: '<path d="M4 12c2.5-3.2 6-4.5 10-3.6 2.3.5 4.2 1.7 6 3.6-1.8 1.9-3.7 3.1-6 3.6-4 .9-7.5-.4-10-3.6z"/><path d="M4 12l-1.5-2M4 12l-1.5 2"/><circle cx="16.5" cy="11.2" r=".8"/>',
  micOff: '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M6 11.5a6 6 0 0 0 10.2 4.3M18 11.5c0 .7-.1 1.3-.3 1.9M12 17.5v3M4 4l16 16"/>',
};
const isQuestion = (text) => /(알려|\?|얼마|몇|어때|뭐야)/.test(text);

export default async function render(el, screen, { APIS, call, t }) {
  const top = ui.topBar({ title: t("title", "말하기") });

  // 게스트: 저장하려 할 때 시트
  if (ui.isGuest()) {
    const body = ui.page(el, { top, cls: "s04" });
    body.innerHTML = `<div class="fx-empty">${ui.esc(t("guest_bg", "말로 기록하려면 가입이 필요해요"))}</div>`;
    const d = document.createElement("div");
    d.className = "fx-dim bottom";
    d.innerHTML = `<div class="fx-modal" role="dialog" aria-modal="true" aria-labelledby="g-t">
      <h2 id="g-t">${ui.esc(t("guest_title", "회원가입하면 수조 정보가 저장돼요"))}</h2>
      <p>${ui.esc(t("guest_body", "지금 넣은 마릿수와 가격은 가입 뒤에도 그대로 이어져요."))}</p>
      ${ui.btn(t("guest_signup", "회원가입하고 저장하기"), { attrs: 'data-g="a-04"' })}
      ${ui.btn(t("guest_browse", "계속 둘러보기"), { kind: "secondary", attrs: 'data-g="home"' })}</div>`;
    el.append(d);
    d.querySelector('[data-g="a-04"]').onclick = () => { d.remove(); ui.go("/a-04"); };
    d.querySelector('[data-g="home"]').onclick = () => { d.remove(); ui.go("/"); };
    return;
  }

  const phrases = [
    { ic: "sack", text: t("phrase_feed", "사료 줄였어"), tag: t("tag_todo", "할 일") },
    { ic: "flat", text: t("phrase_dead", "광어 30마리 폐사"), tag: t("tag_damage", "피해 기록") },
    { ic: "check", text: t("phrase_oxygen", "산소 장치 점검했어"), tag: t("tag_todo", "할 일") },
    { ic: "thermo", text: t("phrase_temp", "오늘 수온 알려줘"), tag: t("tag_question", "질문") },
    { ic: "scale", text: t("phrase_ship", "출하 계산해 줘"), tag: t("tag_ship", "출하") },
  ];

  let rec = null;
  const stopRec = () => { try { rec?.abort(); } catch {} rec = null; };

  /* ---------- 듣고 있어요 ---------- */
  function listening() {
    const body = ui.page(el, { top, cls: "s04" });
    body.innerHTML = `
      <div class="s04-ring" aria-hidden="true"><span class="m">${ui.icon("mic", { size: 40 })}</span></div>
      <section class="s04-hd" aria-live="polite">
        <h2>${ui.esc(t("listening", "듣고 있어요"))}</h2>
        <p id="hint">${ui.esc(t("listening_sub", "말이 끝나면 바로 기록해 드려요"))}</p>
      </section>
      ${ui.card(`<div class="hd"><b>${ui.esc(t("phrases_title", "자주 쓰는 말"))}</b><span>${ui.esc(t("phrases_note", "눌러도 바로 기록돼요"))}</span></div>
        ${phrases.map((p, i) => `<button data-p="${i}"><span class="ic">${ICO[p.ic] ? svg(ICO[p.ic]) : ui.icon(p.ic, { size: 18 })}</span><span class="tx">“${ui.esc(p.text)}”</span>${ui.badge(p.tag, "grey")}</button>`).join("")}`, "s04-ph")}
      <button class="s04-cancel" data-back>${ui.esc(t("cancel", "취소"))}</button>`;
    ui.bind(el);
    body.querySelectorAll("[data-p]").forEach((b) => (b.onclick = () => { stopRec(); handle(phrases[+b.dataset.p].text); }));
    startSpeech(body.querySelector("#hint"));
  }

  function startSpeech(hint) {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { hint.textContent = t("no_speech", "이 기기에서는 말 인식을 쓸 수 없어요. 자주 쓰는 말을 누르거나 직접 입력해 주세요."); return; }
    try {
      rec = new SR();
      rec.lang = "ko-KR"; rec.interimResults = false; rec.maxAlternatives = 1;
      rec.onresult = (e) => { const text = e.results[0][0].transcript.trim(); stopRec(); if (text) handle(text); };
      rec.onerror = (e) => { if (e.error === "not-allowed" || e.error === "service-not-allowed") { stopRec(); denied(); } };
      rec.start();
    } catch { /* 이미 시작됨 등: 자주 쓰는 말로 계속 */ }
  }
  window.addEventListener("hashchange", stopRec, { once: true });

  /* ---------- 말 처리 ---------- */
  async function handle(text) {
    if (/출하/.test(text) && /(계산|판단)/.test(text)) return ui.go("/s-03");
    // 서류·양식 이야기면 양식 화면(S-18)에서 AI가 11종 중 맞는 양식을 골라 칸을 채운다 (form_draft)
    if (/(일지|대장|서류|신고서|의뢰서|현황판|결과서|통지서|양식)/.test(text)) return ui.go("/s-18", { voice: text });
    // 화면 열기: '신고 안내 보여 줘' → 확인 시트 뒤 신고 안내(S-09) (시안 09 · 신고 안내를 열까요?)
    // [아니요]면 말한 내용을 버리지 않고 아래 기록 초안 흐름으로 이어간다
    if (/신고/.test(text) && /(안내|보여|열어|알려)/.test(text) && await openReport(text)) return;
    if (isQuestion(text)) return answer(text);
    let draft = null;
    try {
      const { data, mock } = await call(APIS.record_draft, { body: { text } });
      draft = data?.draft && typeof data.draft === "object" ? data.draft : null;
      if (data?.draft === FAIL) draft = null;
      // AI 키가 없어 가짜 답(X-Mock)이면 늘 같은 초안이 오므로, 말한 문장으로 코드가 만든 초안을 쓴다
      if (mock) draft = localDraft(text);
      // AI가 마릿수를 놓쳤는데 문장에 '○마리'가 있으면 그 숫자로 채운다
      else if (draft && draft.fish_count == null) draft.fish_count = countFrom(text);
    } catch { draft = localDraft(text); }
    if (!draft) return ui.go("/s-05", { raw: text });
    if (draft.kind === "폐사") return ui.go("/s-06", { draft, raw: text, building: ui.params().building || "" });
    if (draft.kind === "할 일") return todoDone(text, draft);
    return ui.go("/s-05", { raw: text });
  }

  /* ---------- 화면 열기 확인 (아래 시트) ---------- */
  async function openReport(text) {
    const ok = await ui.confirmBox({
      sheet: true,
      extra: `<div class="s04-open"><q>${ui.esc(text)}</q><h2 id="fx-mt">${ui.esc(t("open_report_title", "신고 안내를 열까요?"))}</h2>
        <p>${ui.esc(t("open_report_body", "최근 폐사 기록으로 신고 단계를 이어서 보여 드려요."))}</p></div>`,
      cancel: t("open_no", "아니요"), ok: t("open_yes", "열기"),
    });
    if (ok) ui.go("/s-09");
    return ok;
  }

  /* ---------- 할 일 체크 완료 ---------- */
  async function todoDone(text, draft) {
    const label = draft.content || text;
    const body = ui.page(el, { top, cls: "s04" });
    const time = new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });
    body.innerHTML = `
      <section class="s04-done" aria-live="polite"><q>${ui.esc(text)}</q>
        <div class="ok" aria-hidden="true">${ui.icon("check", { size: 40 })}</div>
        <h2>${ui.esc(label)}<br>${ui.esc(t("done_recorded", "기록했습니다"))}</h2></section>
      ${ui.card(`
        <div class="fx-kv"><span>${ui.esc(t("kv_item", "항목"))}</span><span>${ui.esc(t("kv_item_prefix", "오늘 할 일 · "))}${ui.esc(label)}</span></div>
        <div class="fx-kv"><span>${ui.esc(t("kv_time", "기록 시각"))}</span><span>${ui.esc(t("today", "오늘"))} ${ui.esc(time)}</span></div>
        <div class="fx-kv"><span>${ui.esc(t("kv_state", "상태"))}</span><span>${ui.badge(t("state_done", "완료"), "solid")}</span></div>`, "s04-kv")}
      <div class="s04-act">${ui.btn(t("go_home", "홈으로"), { attrs: 'data-go="/"' })}</div>
      <div class="fx-btns s04-btns">${ui.btn(t("again", "한 번 더 말하기"), { kind: "secondary", attrs: 'id="again"' })}${ui.btn(t("misheard", "잘못 들었어요"), { kind: "secondary", attrs: 'id="wrong"' })}</div>`;
    ui.bind(el);
    body.querySelector("#again").onclick = () => listening();
    body.querySelector("#wrong").onclick = () => ui.go("/s-05", { raw: text });
    // 할 일 번호는 API(tasks)에서 제목이 맞는 것을 찾아 체크한다 (못 찾으면 건너뜀)
    try {
      const farm = ui.currentFarm();
      const { data } = await call(APIS.tasks, { query: { farm_id: farm.id, date: ui.today() } });
      const key = text.replace(/(했어|했다|줄였어|점검했어)/g, "").trim().slice(0, 2);
      const task = (data?.tasks || []).find((x) => key && x.title.includes(key));
      if (task) await call(APIS.task_check, { body: { farm_id: farm.id, task_id: task.task_id, date: ui.today(), done: true } });
    } catch { /* 서버가 꺼져 있으면 화면만 보여 준다 */ }
  }

  /* ---------- 질문 답변 ---------- */
  async function answer(text) {
    const body = ui.page(el, { top, tab: "speak", cls: "s04" });
    let temp = null, region = t("station_example", "서귀포 남원 관측소"), source = "", isExample = false;
    try {
      const { data } = await call(APIS.status, { query: { farm_id: ui.currentFarm().id } });
      if (data && data.water_temp) { temp = data.water_temp; region = data.region || region; source = data.source || ""; }
    } catch { /* 아래 예시 */ }
    if (temp == null) { temp = 27.4; isExample = true; }
    const gap = Math.round((28 - temp) * 10) / 10;
    body.innerHTML = `
      <div class="s04-ans-q"><span>${ui.esc(t("heard", "이렇게 들었어요"))}</span><h2>“${ui.esc(text)}”</h2></div>
      ${ui.card(`
        <div class="hd"><b>${ui.esc(t("ans_label", "지금 3번 수조 수온"))}</b><span>${isExample ? ui.example(t("example", "예시")) : ""} ${ui.badge(t("tag_question", "질문"), "grey")}</span></div>
        <div class="tp num">${ui.esc(temp.toFixed(1))}°C</div>
        <p class="src">${ui.esc(source || t("ans_source", "10분 전 · 수조 온도계"))}</p>
        ${gap > 0 ? `<div class="fx-box-note warn"><b>${ui.esc(t("ans_gap", "주의보 기준 28.0°C까지 {gap}°C 남았어요").replace("{gap}", gap.toFixed(1)))}</b></div>` : `<div class="fx-box-note warn"><b>${ui.esc(t("ans_over", "주의보 기준 28.0°C를 넘었어요"))}</b></div>`}
        <div class="fx-kv"><span>${ui.esc(region)}</span><span>${isExample ? "26.8°C" : ui.esc(temp.toFixed(1) + "°C")}</span></div>`, "s04-ans")}
      <p class="s04-ans-note">${ui.esc(t("ans_note", "수온 · 특보 · 할 일 같은 정해진 정보만 답해요. 병명과 약은 답하지 않아요."))}</p>
      <div class="fx-btns s04-act" style="margin-top:8px">${ui.btn(t("ans_week", "주간 수온 보기"), { kind: "secondary", attrs: 'data-go="/s-26"' })}${ui.btn(t("again", "한 번 더 말하기"), { attrs: 'id="again"' })}</div>`;
    ui.bind(el);
    body.querySelector("#again").onclick = () => listening();
  }

  /* ---------- 권한 거부 · 마이크 ---------- */
  function denied() {
    const body = ui.page(el, { top, cls: "s04", bottom: `<div style="display:flex;flex-direction:column;gap:8px;width:100%">${ui.btn(t("open_settings", "기기 설정 열기"), { attrs: 'id="settings"' })}${ui.btn(t("manual", "직접 입력하기"), { kind: "secondary", attrs: 'id="manual"' })}</div>` });
    body.innerHTML = `
      <section class="s04-den"><div class="ic" aria-hidden="true">${svg(ICO.micOff, 40)}</div>
        <h2>${ui.esc(t("denied_title", "마이크를 쓸 수 없어요"))}</h2>
        <p>${ui.esc(t("denied_body", "말로 폐사와 증상을 기록하려면 마이크 권한이 필요해요."))}</p></section>
      ${ui.card(`<b>${ui.esc(t("denied_how", "켜는 방법"))}</b><p>${ui.esc(t("denied_how_body", "기기 설정 → 장담 → 마이크 켜기"))}</p>`, "s04-how")}`;
    ui.bind(el);
    el.querySelector("#settings").onclick = () => ui.snackbar(t("settings_snack", "기기의 설정 앱에서 마이크를 켜 주세요"));
    el.querySelector("#manual").onclick = () => ui.go("/s-06", { manual: true });
  }

  // 양식동이 둘 이상이면 먼저 되묻는다 (IA)
  const s = ui.getState();
  if (s.buildings.length >= 2 && !ui.params().building) {
    const body = ui.page(el, { top, cls: "s04" });
    body.innerHTML = `<h2 class="fx-h1">${ui.esc(t("ask_building", "몇 번 양식동이에요?"))}</h2>${ui.chips("bld", s.buildings.map((b) => b.name), "")}`;
    ui.bind(el);
    ui.onChips(body, "bld", (v) => { sessionStorage.setItem("gh.params", JSON.stringify({ building: v })); listening(); });
    return;
  }
  if (ui.params().denied) return denied();
  listening();
}
