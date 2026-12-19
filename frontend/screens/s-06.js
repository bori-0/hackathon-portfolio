// '폐사 기록 확인 · 완료' 화면 (S-06, /s-06) — 마릿수를 한 번 확인하고 저장. 고치기는 직접 입력 폼. 사진·수온(출처)·용존산소
// 관련 기능: F-04 · 시안: 09 S-06 폐사 기록 확인 · 완료, S-06 폐사 기록 · 직접 입력
// 입력: copy/s-06.json · components/ui.js · design/screens/s-06.json
import * as ui from "../components/ui.js";

const SYMPTOMS = ["배가 부었어요", "아가미 색이 변했어요", "비늘이 벗겨졌어요", "힘없이 떠 있어요", "기타"];
const MAX_PHOTOS = 5;
// 시안(09 · S-06 확인 · 직접 입력) 크기: 표 행 45 · 라벨 13/700 · 입력 48(반경 14) · 칩 36 · 버튼 알약
const CSS = `
.s06 .fx-body { gap: 12px; }
.s06-q { text-align: center; display: flex; flex-direction: column; gap: 4px; margin: 4px 0 40px; }
.s06-q q { font-size: 13px; color: var(--color-text-muted); }
.s06-q h1 { font-size: 24px; font-weight: 800; }
.s06-q mark { background: var(--alert-adv-bg); color: var(--color-text); border-radius: 6px; padding: 0 4px; }
.s06-tbl { padding: 4px 18px; gap: 0; border-radius: 22px; }
.s06-tbl .fx-kv { padding: 0; min-height: 45px; align-items: center; font-size: 13px; }
.s06-tbl .fx-kv > span:last-child { font-size: 14px; font-weight: 700; }
.s06-tbl .fx-badge { font-size: 11px; min-height: 22px; }
.s06-hint { font-size: 12px; color: var(--color-text-muted); line-height: 1.4; padding: 0 2px; }
.s06-auto { padding: 16px 18px 14px; gap: 10px; border-radius: 22px; }
.s06-auto .hd { display: flex; justify-content: space-between; align-items: center; }
.s06-auto .hd b { font-size: 13px; font-weight: 800; }
.s06-auto .hd .fx-badge { font-size: 11px; min-height: 22px; color: var(--color-text); }
.s06-auto .box { border-radius: var(--radius-tile); background: var(--color-tint); padding: 8px 12px; display: flex; flex-direction: column; }
.s06-auto .box small { font-size: 11px; color: var(--color-text-muted); }
.s06-auto .box b { font-size: 17px; font-weight: 800; }
.s06-auto p { font-size: 12px; color: var(--color-text-muted); }
.s06-act { display: flex; gap: 8px; margin-top: 2px; }
.s06-act .fx-btn { border-radius: var(--radius-pill); }
.s06-act .fx-btn.secondary { flex: 0 0 116px; border-color: var(--color-border-strong); }
.s06-act .fx-btn.full { flex: 1; }
.s06f .fx-body { gap: 14px; }
.s06f .fx-field { gap: 8px; }
.s06f .fx-label { font-size: 13px; font-weight: 700; }
.s06f .fx-label .fx-badge { font-size: 11px; min-height: 20px; padding: 0 7px; color: var(--color-text); }
.s06f input, .s06f select { width: 100%; box-sizing: border-box; height: 48px; min-height: 48px; padding: 0 14px; font: inherit; font-size: 15px; color: var(--color-text); border: 1px solid var(--color-border); border-radius: 14px; background: var(--color-bg); }
.s06f select { appearance: none; -webkit-appearance: none; padding-right: 40px; }
.s06f .sel { position: relative; display: block; }
.s06f .sel .ico { position: absolute; right: 14px; top: 50%; transform: translateY(-50%); pointer-events: none; }
.s06f .dt { display: flex; gap: 8px; }
.s06f .dt input[type="time"] { flex: 0 0 128px; }
.s06f .cnt { display: flex; align-items: center; gap: 8px; height: 64px; padding: 0 10px; border: 1px solid var(--color-border); border-radius: 18px; }
.s06f .cnt button { flex: none; width: 44px; height: 44px; border-radius: 50%; border: 1px solid var(--color-border); background: var(--color-bg); color: var(--color-text); font-size: 22px; cursor: pointer; display: flex; align-items: center; justify-content: center; padding: 0; }
.s06f .cnt button.plus { background: var(--color-primary); border-color: var(--color-primary); color: var(--color-bg); }
.s06f .cnt label { flex: 1; display: flex; align-items: baseline; justify-content: center; gap: 0; font-size: 24px; font-weight: 800; cursor: text; }
.s06f .cnt input { width: 3.2em; height: auto; min-height: 0; padding: 0; border: 0; text-align: right; font-size: 24px; font-weight: 800; background: none; -moz-appearance: textfield; }
.s06f .cnt input::-webkit-inner-spin-button { -webkit-appearance: none; }
.s06f .cnt input:focus { outline: none; text-decoration: underline; }
.s06f .fx-chips { gap: 8px; }
.s06f .fx-chip { min-height: 36px; padding: 0 12px; font-size: 13px; font-weight: 700; }
.s06f .fx-chips.soft .fx-chip.on { background: var(--alert-pre-bg); color: var(--color-primary); border-color: var(--color-primary); }
.s06f .fx-thumb { width: 72px; height: 72px; font-size: 12px; }
.s06f .auto { border-radius: 18px; background: var(--color-tint); padding: 14px 16px; display: flex; flex-direction: column; gap: 4px; }
.s06f .auto .hd { display: flex; justify-content: space-between; }
.s06f .auto .hd b { font-size: 13px; font-weight: 800; }
.s06f .auto .hd span { font-size: 12px; font-weight: 700; color: var(--color-primary); }
.s06f .auto p { font-size: 12px; color: var(--color-text-muted); }
.s06f .auto .af { font-size: 12px; font-weight: 800; color: var(--color-primary); }
.s06f #save { border-radius: var(--radius-pill); margin-top: 4px; }
.s06-after { display: flex; flex-direction: column; gap: 12px; text-align: left; }
.s06-after h2 { display: flex; align-items: center; gap: 6px; font-size: 18px; font-weight: 800; }
.s06-after h2 .ico { color: var(--alert-adv-fg); flex: none; }
.s06-after .ls { list-style: none; margin: 0; padding: 2px 16px; border: 1px solid var(--color-border); border-radius: 18px; }
.s06-after .ls li { display: flex; align-items: center; gap: 10px; min-height: 47px; font-size: 14px; }
.s06-after .ls li + li { border-top: 1px solid var(--color-border); }
.s06-after .ck { flex: none; width: 22px; height: 22px; border-radius: 6px; border: 1.5px solid var(--color-border-strong); display: flex; align-items: center; justify-content: center; color: var(--color-bg); }
.s06-after li.on .ck { background: var(--color-primary); border-color: var(--color-primary); }
.s06-after .l { flex: 1; font-weight: 500; }
.s06-after .v { font-size: 12px; color: var(--color-text-muted); }
.s06-after .fx-box-note { font-size: 13px; line-height: 1.5; word-break: keep-all; }
.s06-after .nc { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--color-text-muted); }
.fx-dim .s06-after + .fx-modal-btns .fx-btn { border-radius: var(--radius-pill); }
`;
if (!document.getElementById("css-s-06")) document.head.insertAdjacentHTML("beforeend", `<style id="css-s-06">${CSS}</style>`); // IA: 한 기록에 최대 5장 (임시값)

// 말에서 수조·크기·증상을 찾는다 (문장에 없는 값은 null → '빠진 칸')
function fromRaw(raw = "") {
  const tank = raw.match(/(\d+)\s*번\s*수조/);
  const size = raw.match(/(\d+)\s*(cm|센티)/);
  let symptom = null;
  if (/배가\s*부/.test(raw)) symptom = "배가 부었어요";
  else if (/아가미/.test(raw)) symptom = "아가미 색이 변했어요";
  else if (/비늘/.test(raw)) symptom = "비늘이 벗겨졌어요";
  else if (/(떠\s*있|힘없)/.test(raw)) symptom = "힘없이 떠 있어요";
  return { tank: tank ? `${tank[1]}번 수조` : null, size: size ? Number(size[1]) : null, symptom };
}
const tankNames = () => {
  const s = ui.getState();
  const names = (s.tanks || []).map((x) => x.name);
  return names.length ? names : Array.from({ length: ui.currentFarm().tanks || 6 }, (_, i) => `${i + 1}번 수조`);
};

export default async function render(el, screen, { APIS, call, t }) {
  const p = ui.params();
  const draft = p.draft || null;
  const raw = p.raw || "";
  const guess = fromRaw(raw);
  const now = new Date(Date.now() + 9 * 3600e3);
  const rec = {
    date: draft?.record_date || null,
    time: now.toISOString().slice(11, 16),
    tank: guess.tank || p.tank || null,
    building: p.building || "",
    species: "광어",
    count: draft?.fish_count ?? null,
    size: guess.size,
    symptom: guess.symptom,
    photos: [],
    oxygen: null,
  };
  const tankInfo = () => (ui.getState().tanks || []).find((x) => x.name === rec.tank);
  const after = () => { const tk = tankInfo(); return tk && rec.count ? `${ui.fmt(tk.count)} → ${ui.fmt(Math.max(0, tk.count - rec.count))}` : null; };
  const autoLine = () => {
    const a = after();
    return a ? ui.esc(t("auto_after", "현재 마릿수 {a}마리로 줄어요").replace("{a}", a)) : ui.esc(t("auto_after_unknown", "현재 마릿수 [0] → [0]마리로 줄어요"));
  };
  const dateLabel = () => (rec.date === ui.today() ? `${t("today", "오늘")} ` : "") + (rec.date ? `${Number(rec.date.slice(5, 7))}월 ${Number(rec.date.slice(8, 10))}일` : "") + ` ${rec.time}`;

  /* ---------- 확인 · 완료 ---------- */
  function confirmView() {
    const body = ui.page(el, {
      top: ui.topBar({ title: t("title", "말하기") }),
      cls: "s06",
    });
    const miss = (v) => (v == null || v === "" ? `— ${ui.badge(t("missing", "빠진 칸"), "warn")}` : ui.esc(v));
    body.innerHTML = `
      <section class="s06-q">${raw ? `<q>${ui.esc(raw)}</q>` : ""}
      <h1>${ui.esc(t("q_prefix", "광어"))} ${rec.count != null ? `<mark>${ui.esc(ui.fmt(rec.count))}${ui.esc(t("unit_fish", "마리"))}</mark>` : ui.needsCheck(t("needs_check", "확인 필요"))} ${ui.esc(t("q_suffix", "맞나요?"))}</h1></section>
      ${ui.card(`
        <div class="fx-kv"><span>${ui.esc(t("kv_date", "날짜"))}</span><span>${rec.date ? ui.esc(dateLabel()) : `${ui.needsCheck(t("needs_check", "확인 필요"))}`}</span></div>
        <div class="fx-kv"><span>${ui.esc(t("kv_tank", "수조"))}</span><span>${miss(rec.tank)}</span></div>
        <div class="fx-kv"><span>${ui.esc(t("kv_count", "마릿수"))}</span><span style="color:var(--alert-adv-fg)">${rec.count != null ? ui.esc(ui.fmt(rec.count) + t("unit_fish", "마리")) : ui.needsCheck(t("needs_check", "확인 필요"))}</span></div>
        <div class="fx-kv"><span>${ui.esc(t("kv_size", "크기"))}</span><span>${miss(rec.size != null ? rec.size + "cm" : null)}</span></div>
        <div class="fx-kv"><span>${ui.esc(t("kv_symptom", "증상"))}</span><span>${miss(rec.symptom)}</span></div>`, "s06-tbl")}
      ${rec.size == null ? `<p class="s06-hint">${ui.esc(t("size_hint", "크기를 말하지 않았어요. \"크기 35센티\"처럼 말하거나 고치기에서 넣어 주세요."))}</p>` : ""}
      ${ui.card(`<div class="hd"><b>${ui.esc(t("auto_title", "함께 남는 값"))}</b>${ui.badge(t("auto", "자동"), "grey")}</div>
        <div class="fx-grid2">
          <div class="box"><small>${ui.esc(t("auto_temp", "그 시각 수조 수온"))}</small><b>[00.0]°C</b></div>
          <div class="box"><small>${ui.esc(t("auto_oxygen", "용존산소"))}</small><b>[0.0]ppm</b></div>
        </div><p>${autoLine()}</p>`, "s06-auto")}
      <div class="s06-act"><button class="fx-btn secondary" id="edit">${ui.esc(t("edit", "고치기"))}</button>${ui.btn(t("save_ok", "맞아요, 저장"), { attrs: 'id="ok"' })}</div>`;
    ui.bind(el);
    el.querySelector("#edit").onclick = () => formView();
    el.querySelector("#ok").onclick = () => (rec.count == null || !rec.date ? formView() : save());
  }

  /* ---------- 직접 입력 (고치기) ---------- */
  function formView() {
    const body = ui.page(el, { top: ui.topBar({ title: t("form_title", "폐사 기록") }), tab: "me", cls: "s06f" });
    const chev = ui.icon("chevD", { size: 18 });
    const d = rec.date || ui.today();
    body.innerHTML = `
      <label class="fx-field"><span class="fx-label">${ui.esc(t("kv_date", "날짜"))}</span>
        <span class="dt"><input type="date" id="d" value="${d}" max="${ui.today()}"><input type="time" id="tm" value="${rec.time}" aria-label="${ui.esc(t("kv_time", "시각"))}"></span></label>
      <div class="fx-grid2">
        <label class="fx-field"><span class="fx-label">${ui.esc(t("kv_tank", "수조"))}</span><span class="sel"><select id="tank">${tankNames().map((n) => `<option ${n === rec.tank ? "selected" : ""}>${ui.esc(n)}</option>`).join("")}</select>${chev}</span></label>
        <label class="fx-field"><span class="fx-label">${ui.esc(t("kv_species", "어종"))}</span><span class="sel"><select id="sp"><option>${ui.esc(t("sp_flatfish", "광어"))}</option></select>${chev}</span></label>
      </div>
      <div class="fx-field"><span class="fx-label">${ui.esc(t("kv_count", "마릿수"))}</span>
        <div class="cnt"><button type="button" id="minus" aria-label="${ui.esc(t("minus", "한 마리 빼기"))}">−</button>
          <label><input type="number" id="cntIn" inputmode="numeric" min="0" placeholder="0" aria-label="${ui.esc(t("count_input", "마릿수 직접 입력"))}"><span>${ui.esc(t("unit_fish", "마리"))}</span></label>
          <button type="button" class="plus" id="plus" aria-label="${ui.esc(t("plus", "한 마리 더하기"))}">+</button></div><output id="cnt" aria-live="polite" hidden></output></div>
      <label class="fx-field" for="size"><span class="fx-label">${ui.esc(t("kv_size", "크기"))} ${ui.badge(t("optional", "선택"), "grey")}</span>
        <input id="size" name="size" value="${ui.esc(rec.size ?? "")}" placeholder="${ui.esc(t("size_ph", "예: 35cm"))}" inputmode="numeric"></label>
      <div class="fx-field"><span class="fx-label">${ui.esc(t("kv_symptom", "증상"))} ${ui.badge(t("optional", "선택"), "grey")}</span>
        <div class="soft-wrap">${ui.chips("sym", SYMPTOMS.map((x) => ({ value: x, label: t("sym_" + SYMPTOMS.indexOf(x), x) })), rec.symptom)}</div></div>
      <!-- [시안 없음] IA 기준: 사진 찍기·첨부 (최대 5장), 처리하기 전에 찍어 두기 -->
      <div class="fx-field"><span class="fx-label">${ui.esc(t("photo", "사진"))} ${ui.badge(t("optional", "선택"), "grey")} <small class="muted" style="font-size:12px;font-weight:500">${ui.esc(t("photo_hint", "처리하기 전에 찍어 두세요"))}</small></span>
        <div class="fx-thumbs" id="thumbs"></div>
        <input type="file" id="photo" accept="image/*" capture="environment" multiple hidden></div>
      <div class="auto"><div class="hd"><b>${ui.esc(t("auto_title", "함께 남는 값"))}</b><span>${ui.esc(t("auto", "자동"))}</span></div>
        <p>${ui.esc(t("auto_line", "그 시각 수조 수온 [00.0]°C · 용존산소 [0.0]ppm"))}</p>
        <b class="af" id="after">${autoLine()}</b></div>
      ${ui.btn(t("save", "저장"), { attrs: 'id="save"' })}`;
    ui.bind(el);
    body.querySelector(".soft-wrap .fx-chips").classList.add("soft");
    const out = body.querySelector("#cnt"), cin = body.querySelector("#cntIn");
    const paint = () => { out.textContent = rec.count == null ? t("count_unknown", "확인 필요") : `${ui.fmt(rec.count)}${t("unit_fish", "마리")}`; cin.value = rec.count ?? ""; body.querySelector("#after").innerHTML = autoLine(); };
    paint();
    body.querySelector("#minus").onclick = () => { rec.count = Math.max(0, (rec.count || 0) - 1); paint(); };
    body.querySelector("#plus").onclick = () => { rec.count = (rec.count || 0) + 1; paint(); };
    cin.oninput = () => { rec.count = cin.value === "" ? null : Math.max(0, Math.floor(+cin.value)); out.textContent = rec.count == null ? t("count_unknown", "확인 필요") : `${ui.fmt(rec.count)}${t("unit_fish", "마리")}`; };
    body.querySelector("#tank").onchange = (e) => { rec.tank = e.target.value; paint(); };
    if (!rec.tank) rec.tank = body.querySelector("#tank").value;
    ui.onChips(body, "sym", (v) => (rec.symptom = v));
    const thumbs = body.querySelector("#thumbs"), file = body.querySelector("#photo");
    const drawThumbs = () => {
      thumbs.innerHTML = rec.photos.map((src, i) => `<button type="button" class="fx-thumb" data-i="${i}" style="background:center/cover url('${src}');border-style:solid" aria-label="${ui.esc(t("photo_remove", "사진 빼기"))}"></button>`).join("") +
        (rec.photos.length < MAX_PHOTOS ? `<button type="button" class="fx-thumb" id="addPhoto">${ui.icon("camera")}<span>${ui.esc(t("photo_add", "사진 찍기"))} ${rec.photos.length}/${MAX_PHOTOS}</span></button>` : "");
      thumbs.querySelector("#addPhoto")?.addEventListener("click", () => file.click());
      thumbs.querySelectorAll("[data-i]").forEach((b) => (b.onclick = () => { rec.photos.splice(+b.dataset.i, 1); drawThumbs(); }));
    };
    drawThumbs();
    file.onchange = () => {
      [...file.files].slice(0, MAX_PHOTOS - rec.photos.length).forEach((f) => {
        const r = new FileReader();
        r.onload = () => { rec.photos.push(r.result); drawThumbs(); };
        r.readAsDataURL(f);
      });
      file.value = "";
    };
    body.querySelector("#save").onclick = () => {
      rec.date = body.querySelector("#d").value || ui.today();
      rec.time = body.querySelector("#tm").value || rec.time;
      const sz = body.querySelector("#size").value.trim();
      rec.size = sz ? Number(sz.replace(/[^\d.]/g, "")) || null : null;
      if (rec.count == null || rec.count <= 0) { ui.snackbar(t("need_count", "마릿수를 넣어 주세요")); return; }
      save();
    };
  }

  /* ---------- 저장 ---------- */
  async function save() {
    const farm = ui.currentFarm();
    const content = `${rec.tank || ""} ${rec.species} ${rec.count}마리 폐사${rec.symptom ? ` · ${rec.symptom}` : ""}`.trim();
    try {
      await call(APIS.record_save, { body: { farm_id: farm.id, record_date: rec.date, kind: "폐사", fish_count: rec.count, content, raw_text: raw || content } });
    } catch { /* 서버가 꺼져 있어도 이 기기에는 남긴다 */ }
    ui.setState((s) => {
      const tanks = (s.tanks || []).map((x) => (x.name === rec.tank ? { ...x, count: Math.max(0, (x.count || 0) - rec.count) } : x));
      return {
        tanks,
        records: [...(s.records || []), {
          id: Date.now(), date: rec.date, time: rec.time, kind: "폐사", building: rec.building, tank: rec.tank, species: rec.species, count: rec.count,
          size: rec.size, symptom: rec.symptom, temp: null, tempSource: "", oxygen: rec.oxygen, photos: rec.photos.slice(0, MAX_PHOTOS),
          content, raw, via: raw ? "말로 기록" : "직접 입력", createdAt: new Date().toISOString(),
        }],
      };
    });
    // IA: 폐사 기록 직후 신고 안내(S-09)를 연다. 특약 있음이면 S-09가 S-10으로 보낸다
    // 시안(09 · 폐사체를 처리하기 전에 확인하세요): 아래 시트 · 남긴 값 체크 목록 · 경고 상자 · 확인 필요
    const row = (on, label, val) => `<li class="${on ? "on" : ""}"><span class="ck" aria-hidden="true">${on ? ui.icon("check", { size: 14 }) : ""}</span><span class="l">${ui.esc(label)}</span><span class="v">${ui.esc(val)}</span></li>`;
    const toReport = await ui.confirmBox({
      sheet: true,
      extra: `<div class="s06-after"><h2 id="fx-mt">${ui.icon("alert", { size: 22 })}<span>${ui.esc(t("after_title", "폐사체를 처리하기 전에 확인하세요"))}</span></h2>
        <ul class="ls">${row(rec.count != null, t("after_ck_count", "수량을 남겼어요"), rec.count != null ? `${ui.fmt(rec.count)}${t("unit_fish", "마리")}` : t("needs_check", "확인 필요"))}
          ${row(!!rec.symptom, t("after_ck_symptom", "증상을 남겼어요"), rec.symptom || "—")}
          ${row(rec.photos.length > 0, t("after_ck_photo", "사진을 남겼어요"), rec.photos.length ? t("after_photo_n", "{n}장").replace("{n}", rec.photos.length) : "—")}</ul>
        <p class="fx-box-note warn">${ui.esc(t("after_warn", "처리한 뒤에는 수량과 증상을 다시 확인할 수 없어요. 관할 시·군·구 안내에 따라 처리하고, 병이 의심되면 검체를 남겨 두세요."))}</p>
        <p class="nc">${ui.needsCheck(t("needs_check", "확인 필요"))}<span>${ui.esc(t("after_nc", "지자체마다 처리 방법이 달라요"))}</span></p></div>`,
      ok: t("after_report", "신고 안내로 가기"), cancel: t("after_list", "기록 보기"),
    });
    ui.go(toReport ? "/s-09" : "/s-08");
  }

  if (p.manual || !draft) formView(); else confirmView();
}
