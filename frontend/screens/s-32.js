// '수조 추가·수정' 화면 (S-32, /s-32) — 수조 이름·동·어종·입식일·마릿수·평균 무게·수조 온도계. 수정일 때 수조 삭제
// 관련 기능: F-07 · 시안: 15 내 정보 · 수조 추가, 내 정보 · 수조 수정 [피그마 추가 12/19]
// 입력: copy/s-32.json · components/ui.js · design/screens/s-32.json
import * as ui from "../components/ui.js";

// 시안(15 · 수조 추가/수정): 고르기 칸 오른쪽은 가는 꺾쇠(⌄) — 공통 삼각 화살표 대신 chevD 아이콘을 얹는다
const CSS = `
.s32 .s32-sel { position: relative; display: flex; align-items: center; }
.s32 .s32-sel select { flex: 1; min-width: 0; background-image: none; padding-right: 44px; }
.s32 .s32-chev { position: absolute; right: 14px; pointer-events: none; color: var(--color-text); }
.s32 .fx-label { font-size: 13px; }
`;
if (!document.getElementById("css-s-32")) document.head.insertAdjacentHTML("beforeend", `<style id="css-s-32">${CSS}</style>`);
const sel = (inner) => `<span class="s32-sel">${inner}${ui.icon("chevD", { size: 20, cls: "s32-chev" })}</span>`;

export default async function render(el, screen, { t }) {
  const id = ui.params().tankId;
  const s = ui.getState();
  const cur = id ? (s.tanks || []).find((x) => String(x.id) === String(id)) : null;
  const editing = !!cur;
  const x = cur ? { ...cur } : { name: "", building: "", species: "광어", stockedAt: "", count: null, weightG: null, thermo: false };
  const blds = (s.buildings || []).map((b) => b.name.replace("양식동", "동"));

  const body = ui.page(el, { top: ui.topBar({ title: editing ? t("title_edit", "수조 수정") : t("title_add", "수조 추가") }), tab: "me", cls: "s32" });
  body.innerHTML = `
    ${ui.field({ id: "name", label: t("name", "수조 이름"), value: x.name, placeholder: t("name_ph", "예: 7번 수조") })}
    <div class="fx-grid2">
      <label class="fx-field"><span class="fx-label">${ui.esc(t("building", "동"))}</span>${sel(`<select id="bld"><option value="">${ui.esc(t("choose", "선택"))}</option>${blds.map((b) => `<option ${b === x.building ? "selected" : ""}>${ui.esc(b)}</option>`).join("")}</select>`)}</label>
      <label class="fx-field"><span class="fx-label">${ui.esc(t("species", "어종"))}</span>${sel(`<select id="sp"><option>${ui.esc(t("flatfish", "광어"))}</option></select>`)}</label>
    </div>
    <label class="fx-field"><span class="fx-label">${ui.esc(t("stocked", "입식일"))}</span><span class="fx-input-wrap"><input type="date" id="st" value="${ui.esc(x.stockedAt || "")}" max="${ui.today()}"></span></label>
    <div class="fx-grid2">
      ${ui.field({ id: "cnt", label: t("count", "마릿수"), type: "number", value: x.count ?? "", placeholder: "[0]", unit: t("unit_fish", "마리"), attrs: 'inputmode="numeric" min="0"' })}
      ${ui.field({ id: "wt", label: t("weight", "평균 무게"), type: "number", value: x.weightG ?? "", placeholder: "[000]", unit: "g", attrs: 'inputmode="numeric" min="0"' })}
    </div>
    <div class="fx-field"><span class="fx-label">${ui.esc(t("thermo", "수조 온도계"))}</span>
      <div class="seg">${ui.chips("thermo", [{ value: "있음", label: t("yes", "있음") }, { value: "없음", label: t("no", "없음") }], x.thermo ? "있음" : "없음")}</div>
      <span class="fx-help">${ui.esc(t("thermo_help", "온도계가 없으면 가까운 관측소 수온을 써요"))}</span></div>
    <p class="fx-note">${ui.esc(editing ? t("note_edit", "마릿수는 폐사·출하를 기록하면 자동으로 바뀌어요. 직접 고치면 그 값부터 다시 세요.") : t("note_add", "모르는 칸은 비워 두고 나중에 넣어도 돼요."))}</p>
    ${ui.btn(editing ? t("save", "저장") : t("add", "수조 추가"), { attrs: 'id="save"' })}
    ${editing ? `<button class="fx-btn full" id="del" style="background:var(--color-bg);color:var(--alert-warn-bg);border-color:var(--alert-warn-bg)">${ui.esc(t("delete", "수조 삭제"))}</button>` : ""}`;
  body.style.cssText += "gap:18px;padding-top:8px"; // 시안: 본문 gap18 · 위 여백 8
  ui.bind(el);
  body.querySelector(".seg .fx-chips").classList.add("seg");
  ui.onChips(body, "thermo", (v) => (x.thermo = v === "있음"));
  body.querySelector("#save").onclick = () => {
    const num = (sel) => { const v = body.querySelector(sel).value; return v === "" ? null : Math.max(0, Number(v)); };
    const next = { ...x, name: body.querySelector("#name").value.trim(), building: body.querySelector("#bld").value, stockedAt: body.querySelector("#st").value, count: num("#cnt"), weightG: num("#wt") };
    if (!next.name) { ui.snackbar(t("need_name", "수조 이름을 넣어 주세요")); return; }
    ui.setState((st) => {
      const list = st.tanks || [];
      return { tanks: editing ? list.map((y) => (String(y.id) === String(id) ? next : y)) : [...list, { ...next, id: Date.now() }] };
    });
    ui.snackbar(editing ? t("saved", "저장했어요") : t("added", "수조를 추가했어요"));
    ui.back();
  };
  body.querySelector("#del")?.addEventListener("click", async () => {
    const ok = await ui.confirmBox({ title: t("del_title", "{name}를 삭제할까요?").replace("{name}", x.name), body: ui.esc(t("del_body", "이 수조의 정보가 지워져요. 기록은 남아요.")), ok: t("del_ok", "삭제하기"), cancel: t("cancel", "취소"), danger: true });
    if (!ok) return;
    ui.setState((st) => ({ tanks: (st.tanks || []).filter((y) => String(y.id) !== String(id)) }));
    ui.go("/s-14");
  });
}
