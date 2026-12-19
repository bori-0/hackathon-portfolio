// '기록 상세' 화면 (S-23, /s-23) — 기록 하나의 내용(수조·마릿수·증상·수온(출처)·사진)을 보고 고치거나 지운다. 고치면 '수정됨', 지우기는 확인 시트
// 관련 기능: F-04 · 시안: 10 S-23 기록 상세 · 기록 고치기 · 기록 지우기 확인
// 입력: copy/s-23.json · components/ui.js · design/screens/s-23.json
import * as ui from "../components/ui.js";

const SYMPTOMS = ["배가 부었어요", "아가미 색이 변했어요", "비늘이 벗겨졌어요", "힘없이 떠 있어요", "기타"];
// 사진 자리 그림 (시안: 옅은 틴트 상자 안 산·해 그림)
const PH = `<svg viewBox="0 0 76 58" width="76" height="58" aria-hidden="true"><rect width="76" height="58" rx="6" fill="var(--color-border)"/><circle cx="25" cy="20" r="7" fill="var(--color-border-strong)" opacity=".55"/><path d="M0 58l24-22 14 12 12-9 26 19z" fill="var(--color-border-strong)" opacity=".55"/></svg>`;
// 시안(10 · S-23) 크기: 카드 패딩 4/18 · 항목 제목 15/700 + 값 13 · 사진 3장 · 버튼 52
const CSS = `
.s23 .fx-body { gap: 14px; padding-top: 4px; }
.s23 .s23-card { padding: 4px 18px; border-radius: 18px; gap: 0; }
.s23 .s23-item { display: flex; align-items: center; gap: 8px; padding: 16px 0; }
.s23 .s23-item + .s23-item { border-top: 1px solid var(--color-border); }
.s23 .s23-item > div { flex: 1; display: flex; flex-direction: column; gap: 2px; }
.s23 .s23-item b { font-size: 15px; font-weight: 700; }
.s23 .s23-item p { font-size: 13px; color: var(--color-text-muted); }
.s23 .s23-sec { font-size: 13px; font-weight: 700; color: var(--color-text-muted); padding: 6px 4px 0; }
.s23 .s23-photos { display: flex; justify-content: space-around; padding: 0 4px; min-height: 100px; align-items: center; }
.s23 .s23-ph { width: 76px; height: 58px; border-radius: 6px; overflow: hidden; flex: none; }
.s23 .s23-meta { font-size: 13px; color: var(--color-text-muted); display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.s23 .fx-btns .fx-btn { border-radius: 16px; }
.s23 .fx-btn.outline { border-width: 1.5px; }
.s23-edit .fx-body { gap: 18px; }
.s23-edit .s23-raw { font-size: 14px; font-weight: 700; background: var(--alert-pre-bg); padding: 12px 14px; letter-spacing: -.3px; word-break: keep-all; }
.s23-del .fx-box-note.warn { font-weight: 700; }
.s23-del .fx-modal-btns .fx-btn { border-radius: var(--radius-pill); }
.s23-del .fx-btn.secondary { border-color: var(--color-border-strong); }
.s23-del .fx-btn.danger { background: var(--alert-adv-fg); }
.s23-edit .fx-label { font-size: 13px; font-weight: 500; }
.s23-edit .fx-input-wrap input, .s23-edit select { min-height: 48px; font-size: 16px; padding: 0 14px; }
.s23-edit .fx-field { gap: 6px; }
.s23-edit .fx-card.tight { padding: 10px 10px; border-radius: 16px; }
.s23-edit .s23-step button { width: 44px; height: 44px; font-size: 22px; }
.s23-edit .s23-step output { font-size: 26px; }
.s23-edit .fx-chip { min-height: 36px; font-size: 14px; }
.s23-edit .s23-auto { background: var(--color-tint); display: flex; flex-direction: column; gap: 6px; padding: 14px 16px; }
.s23-edit .s23-auto b { font-size: 14px; }
.s23-edit .s23-auto small { font-size: 12px; font-weight: 700; color: var(--color-primary); }
.s23-edit .s23-auto .fx-note { font-size: 13px; }
.s23-edit .s23-recount { font-size: 13px; color: var(--color-primary); }
.s23-edit #save { border-radius: var(--radius-pill); }
`;
if (!document.getElementById("css-s-23")) document.head.insertAdjacentHTML("beforeend", `<style id="css-s-23">${CSS}</style>`);
const md = (d) => (d ? `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일` : "");

export default async function render(el, screen, { t }) {
  const id = String(ui.params().id ?? "");
  const stored = (ui.getState().records || []).find((r) => String(r.id) === id);
  // 이 기기에 없는 기록(서버 기록·예시)은 시안 예시로 보여 준다
  const r = stored ? { ...stored } : {
    id, example: true, date: ui.today(), time: "07:12", tank: "3번 수조", building: "2동", count: 30, origCount: 28, edited: true,
    symptom: "배가 하얗게 뜸 · 움직임 느림", temp: 27.4, tempSource: "수조 온도계", photos: [null, null, null], raw: "3번 수조 30마리 죽었어, 배가 부었어", via: "말로 기록", editedAt: "09:30",
  };
  const farm = ui.currentFarm();

  function detail() {
    const body = ui.page(el, { top: ui.topBar({ title: `${t("title_prefix", "폐사 기록")} · ${md(r.date)}` }), tab: "me", cls: "s23" });
    const photos = r.photos || [];
    const item = (k, v, side = "") => `<div class="s23-item"><div><b>${ui.esc(k)}</b><p>${v}</p></div>${side}</div>`;
    body.innerHTML = `
      <section class="fx-card s23-card">
        ${item(t("kv_place", "양식장 · 수조"), `${ui.esc(farm.name)} · ${ui.esc([r.building, r.tank].filter(Boolean).join(" "))}`)}
        ${item(t("kv_count", "폐사 수량"), r.edited && r.origCount != null ? ui.esc(t("changed", "원래 값 {a}마리 → {b}마리로 고침").replace("{a}", ui.fmt(r.origCount)).replace("{b}", ui.fmt(r.count))) : ui.esc(ui.fmt(r.count) + t("unit_fish", "마리")), r.edited ? ui.badge(t("edited", "수정됨"), "grey") : "")}
        ${item(t("kv_symptom", "증상"), ui.esc(r.symptom || "—"))}
        ${item(t("kv_temp", "수온"), r.temp != null ? `${ui.esc(r.temp)}°C · ${ui.esc(t("source", "출처"))}: ${ui.esc(r.tempSource || "—")}` : ui.needsCheck())}
      </section>
      <h2 class="s23-sec">${ui.esc(t("photos", "사진 {n}장").replace("{n}", photos.length))}</h2>
      <div class="s23-photos">${photos.length ? photos.map((src) => `<div class="s23-ph" style="${src ? `background:center/cover url('${src}')` : ""}">${src ? "" : PH}</div>`).join("") : `<p class="s23-meta">${ui.esc(t("no_photo", "사진이 없어요"))}</p>`}</div>
      <p class="s23-meta">${ui.esc(md(r.date))} ${ui.esc(r.time || "")} ${ui.esc(r.via || t("via_manual", "직접 입력"))}${r.edited ? ` · ${ui.esc(md(r.editedDate || r.date))} ${ui.esc(r.editedAt || "")} ${ui.esc(t("edited_at", "수정"))}` : ""}${r.example ? ` ${ui.example()}` : ""}</p>
      <div class="fx-btns">${ui.btn(t("edit", "고치기"), { kind: "outline", attrs: 'id="edit"' })}${ui.btn(t("delete", "지우기"), { kind: "danger-text", attrs: 'id="del"' })}</div>`;
    ui.bind(el);
    body.querySelector("#edit").onclick = edit;
    body.querySelector("#del").onclick = remove;
  }

  function edit() {
    const body = ui.page(el, { top: ui.topBar({ title: t("edit_title", "기록 고치기") }), tab: "me", cls: "s23 s23-edit" });
    let count = r.count || 0, symptom = SYMPTOMS.includes(r.symptom) ? r.symptom : "";
    const tanks = (ui.getState().tanks || []).map((x) => x.name);
    const tankOpts = [...new Set([r.tank, ...tanks].filter(Boolean))];
    body.innerHTML = `
      ${r.raw ? `<div class="fx-box-note s23-raw">${ui.esc(t("raw_note", "“{raw}”로 남긴 기록이에요").replace("{raw}", r.raw))}</div>` : ""}
      <label class="fx-field"><span class="fx-label">${ui.esc(t("kv_date", "날짜"))}</span><span class="fx-input-wrap"><input type="date" id="d" value="${ui.esc(r.date)}" max="${ui.today()}"><input type="time" id="tm" value="${ui.esc(r.time || "")}" style="flex:0 0 116px"></span></label>
      <div class="fx-grid2">
        <label class="fx-field"><span class="fx-label">${ui.esc(t("kv_tank", "수조"))}</span><select id="tank">${tankOpts.map((n) => `<option ${n === r.tank ? "selected" : ""}>${ui.esc(n)}</option>`).join("")}</select></label>
        <label class="fx-field"><span class="fx-label">${ui.esc(t("kv_species", "어종"))}</span><select><option>${ui.esc(t("flatfish", "광어"))}</option></select></label>
      </div>
      <div class="fx-field"><span class="fx-label">${ui.esc(t("kv_fish", "마릿수"))}</span>${ui.card(`<div class="fx-stepnum s23-step"><button type="button" id="minus" aria-label="${ui.esc(t("minus", "한 마리 빼기"))}">−</button><output id="cnt"></output><button type="button" class="plus" id="plus" aria-label="${ui.esc(t("plus", "한 마리 더하기"))}">+</button></div>`, "tight")}</div>
      ${ui.field({ id: "size", label: t("kv_size", "크기"), value: r.size ?? "", placeholder: t("size_ph", "예: 35cm"), unit: "cm", attrs: 'inputmode="numeric"' }).replace("</span>", ` ${ui.badge(t("optional", "선택"), "grey")}</span>`)}
      <div class="fx-field"><span class="fx-label">${ui.esc(t("kv_symptom", "증상"))} ${ui.badge(t("optional", "선택"), "grey")}</span><div class="sym">${ui.chips("sym", SYMPTOMS.map((x, i) => ({ value: x, label: t("sym_" + i, x) })), symptom)}</div></div>
      <div class="fx-box-note s23-auto"><div class="fx-todo-head"><b>${ui.esc(t("auto_title", "함께 남는 값"))}</b><small>${ui.esc(t("auto", "자동"))}</small></div>
        <p class="fx-note">${ui.esc(t("auto_line", "그 시각 수조 수온 [00.0]°C · 용존산소 [0.0]ppm"))}</p>
        <b class="s23-recount">${ui.esc(t("auto_recount", "마릿수를 바꾸면 수조 마릿수도 그만큼 다시 맞춰요"))}</b></div>
      ${ui.btn(t("save", "고친 내용 저장"), { attrs: 'id="save"' })}`;
    ui.bind(el);
    body.querySelector(".sym .fx-chips").classList.add("soft");
    const out = body.querySelector("#cnt");
    const paint = () => (out.textContent = `${ui.fmt(count)}${t("unit_fish", "마리")}`);
    paint();
    body.querySelector("#minus").onclick = () => { count = Math.max(0, count - 1); paint(); };
    body.querySelector("#plus").onclick = () => { count += 1; paint(); };
    ui.onChips(body, "sym", (v) => (symptom = v));
    body.querySelector("#save").onclick = () => {
      const next = { ...r, date: body.querySelector("#d").value || r.date, time: body.querySelector("#tm").value, tank: body.querySelector("#tank").value,
        count, size: Number(body.querySelector("#size").value) || null, symptom: symptom || r.symptom, edited: true, origCount: r.origCount ?? r.count,
        editedAt: new Date(Date.now() + 9 * 3600e3).toISOString().slice(11, 16), editedDate: ui.today() };
      if (!r.example) {
        const diff = count - (r.count || 0); // 폐사가 늘면 수조 마릿수는 그만큼 줄어든다
        ui.setState((s) => ({
          records: s.records.map((x) => (String(x.id) === id ? next : x)),
          tanks: (s.tanks || []).map((x) => (x.name === next.tank ? { ...x, count: Math.max(0, (x.count || 0) - diff) } : x)),
        }));
      }
      Object.assign(r, next);
      ui.snackbar(t("saved", "고친 내용을 저장했어요"));
      detail();
    };
  }

  async function remove() {
    const ok = await new Promise((resolve) => {
      const d = document.createElement("div");
      d.className = "fx-dim bottom s23-del";
      d.innerHTML = `<div class="fx-modal" role="dialog" aria-modal="true" aria-labelledby="del-t">
        <h2 id="del-t">${ui.esc(t("del_title", "이 기록을 지울까요?"))}</h2>
        <p>${ui.esc(t("del_body", "폐사 {n}마리 · {d} 기록을 지우면 {tank} 마릿수가 그만큼 다시 늘어나요.").replace("{n}", ui.fmt(r.count)).replace("{d}", md(r.date)).replace("{tank}", r.tank || ""))}</p>
        <div class="fx-box-note warn">${ui.esc(t("del_warn", "지운 기록은 복구할 수 없어요"))}</div>
        <div class="fx-modal-btns"><button class="fx-btn secondary" data-v="0">${ui.esc(t("cancel", "취소"))}</button><button class="fx-btn danger" data-v="1">${ui.esc(t("delete", "지우기"))}</button></div></div>`;
      document.body.append(d);
      d.querySelectorAll("[data-v]").forEach((b) => (b.onclick = () => { d.remove(); resolve(b.dataset.v === "1"); }));
      d.onclick = (e) => { if (e.target === d) { d.remove(); resolve(false); } };
    });
    if (!ok) return;
    if (!r.example) {
      ui.setState((s) => ({
        records: s.records.filter((x) => String(x.id) !== id),
        tanks: (s.tanks || []).map((x) => (x.name === r.tank ? { ...x, count: (x.count || 0) + (r.count || 0) } : x)),
      }));
    }
    ui.snackbar(t("deleted", "기록을 지웠어요"));
    ui.go("/s-08");
  }

  detail();
}
