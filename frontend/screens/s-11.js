// '처음 설정' 화면 (S-11, /s-11) — 특보 해역(주소로 자동 표시, 확인·변경), 고수온 특약 가입 여부, 수조 정보 입력. 특약과 수조 정보는 건너뛰기 가능
// 관련 기능: F-01, F-03, F-05, F-07 (docs/spec/features.md) · 이 화면은 이 파일만 고친다 · 1/3~3/3 단계는 이 파일 안에서 바꾼다
// 입력: copy/s-11.json · components/ui.js · design/screens/s-11.json · 주소 → 해역 대응은 [추정] (기획서 특보 구역표가 오면 맞춘다)
import * as ui from "../components/ui.js";

// 주소 → 특보 해역·관측소 (IA S-11: 제주시→제주, 서귀포시→서귀포, 한림·대정 쪽→모슬포, 구좌·성산 쪽→성산포 [추정])
const AREAS = [
  { id: "north", station: "제주", match: /제주시/ },
  { id: "south", station: "서귀포", match: /서귀포/ },
  { id: "east", station: "성산포", match: /성산|표선|구좌|우도/ },
  { id: "west", station: "모슬포", match: /한림|대정|한경|안덕/ },
];
const guessArea = (addr = "") => (AREAS.find((a) => a.id !== "north" && a.id !== "south" && a.match.test(addr)) || AREAS.find((a) => a.match.test(addr)) || AREAS[1]).id;

// 시안(171:1409): 단계 바(옅은 바탕) · 주소 줄(핀 아이콘 + 자동) · 해역 카드(pad 8, 간격 4, 줄 반경 18, 원형 라디오) · 아래 이전(116, 흐린 글자)/다음 알약
const CSS = `<style>
.fx-s11 .fx-stepper span { background: var(--color-tint); }
.fx-s11 .fx-stepper span.on { background: var(--color-primary); }
.fx-s11 .fx-bottom .fx-btn { border-radius: var(--radius-pill); min-height: 56px; }
.fx-s11 .fx-bottom .fx-btn.secondary { flex: 0 0 116px; color: var(--color-text-muted); font-weight: 500; }
.fx-s11 .s11-addr { display: flex; align-items: center; gap: 10px; padding: 12px 14px; font-size: 15px; }
.fx-s11 .s11-areas { padding: 8px; gap: 4px; }
.fx-s11 .s11-opt { border: 1px solid var(--color-border); border-radius: 18px; background: var(--color-bg); min-height: 64px; padding: 10px 16px; }
.fx-s11 .s11-opt + .s11-opt { border-top: 1px solid var(--color-border); }
.fx-s11 .s11-opt .fx-row-text b { font-size: 16px; }
.fx-s11 .s11-opt .fx-row-text small { font-size: 12px; }
.fx-s11 .s11-radio { flex: none; width: 22px; height: 22px; border-radius: 50%; border: 1.5px solid var(--color-border); display: flex; align-items: center; justify-content: center; color: transparent; }
.fx-s11 .s11-opt[aria-checked="true"] .s11-radio { background: var(--color-primary); border-color: var(--color-primary); color: var(--color-bg); }
.fx-s11 .s11-note { font-size: 13px; display: flex; gap: 8px; align-items: flex-start; padding: 0 4px; }
.fx-s11 .s11-note .fx-badge { font-size: 12px; min-height: 26px; padding: 0 10px; }
</style>`;
const PIN = '<svg class="ico" aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/></svg>';

export default async function render(el, screen, { t }) {
  const e = ui.esc;
  const s0 = ui.getState();
  const addr = s0.user?.address || "";
  let step = 1;
  const v = {
    area: s0.seaArea || guessArea(addr),
    insurance: "", deductible: s0.deductible || 20,
    rows: 2, cols: 4, stockedAt: "", count: "", weight: "", thermo: "없음",
  };
  const AREA_TEXT = {
    north: [t("area_north", "제주 북부 연안"), t("area_north_sub", "제주시 쪽")],
    south: [t("area_south", "제주 남부 연안"), t("area_south_sub", "서귀포 쪽")],
    east: [t("area_east", "제주 동부 연안"), t("area_east_sub", "성산 · 표선 쪽")],
    west: [t("area_west", "제주 서부 연안"), t("area_west_sub", "한림 · 대정 쪽")],
  };

  function mk(bottom) {
    const top = ui.topBar({ back: false, title: t("app_name", "장담"), step: `${step} / 3` }) + `<div style="padding:0 var(--space-page-x)">${ui.stepper(step, 3)}</div>`;
    const body = ui.page(el, { top, bottom, cls: "fx-s11" });
    body.insertAdjacentHTML("beforebegin", CSS);
    const prev = el.querySelector('[data-act="prev"]');
    if (prev) prev.onclick = () => { if (step > 1) { step -= 1; draw(); } else ui.back(); };
    return body;
  }
  const footer = (nextLabel) => `${ui.btn(t("prev", "이전"), { kind: "secondary narrow", full: false, attrs: 'data-act="prev"' })}${ui.btn(nextLabel, { attrs: 'data-act="next"' })}`;
  const skip = () => `<button class="fx-link" data-act="skip" style="align-self:center">${e(t("skip", "건너뛰기"))}</button>`;

  function draw() {
    window.scrollTo(0, 0);
    if (step === 1) return drawArea();
    if (step === 2) return drawInsurance();
    return drawTanks();
  }

  // 1/3 특보 해역
  function drawArea() {
    const body = mk(footer(t("next", "다음")));
    body.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:6px;padding:16px 4px 0">
        <h2 class="fx-h1">${e(t("area_heading", "주소로 찾은 가까운 해역이에요"))}</h2>
        <p class="fx-sub" style="font-size:14px">${e(t("area_sub", "맞으면 다음, 아니면 목록에서 바꿔 주세요"))}</p></div>
      <div class="s11-addr" style="margin:-4px 0">${PIN}
        <span style="flex:1">${e(addr || t("addr_placeholder", "[입력한 양식장 주소]"))}</span>${ui.badge(t("auto", "자동"), "grey")}</div>
      ${ui.card(`<div role="radiogroup" aria-label="${e(t("area_label", "특보 해역"))}" style="display:flex;flex-direction:column;gap:4px">
        ${AREAS.map((a) => {
          const on = v.area === a.id;
          return `<button type="button" role="radio" aria-checked="${on}" data-area="${a.id}" class="fx-row s11-opt">
            <span class="fx-row-text"><b>${e(AREA_TEXT[a.id][0])}</b><small>${e(AREA_TEXT[a.id][1])}</small></span>
            <span class="s11-radio" aria-hidden="true">${ui.icon("check", { size: 14 })}</span></button>`;
        }).join("")}</div>`, "s11-areas")}
      <p class="fx-note s11-note">${ui.needsCheck(t("needs_check", "확인 필요"))}
        <span>${e(t("area_note", "주소 → 해역 대응표는 특보 구역 기준을 확인한 뒤 확정해요. 주소가 필수라 이 단계는 건너뛸 수 없어요."))}</span></p>`;
    body.querySelectorAll("[data-area]").forEach((b) => (b.onclick = () => { v.area = b.dataset.area; drawArea(); }));
    el.querySelector('[data-act="next"]').onclick = () => { step = 2; draw(); };
  }

  // 2/3 고수온 특약 — [시안 없음] IA 기준으로 만든 임시 화면
  function drawInsurance() {
    const body = mk(footer(t("next", "다음")));
    const OPTS = [t("ins_yes", "가입"), t("ins_no", "미가입"), t("ins_unknown", "모르겠어요")];
    body.innerHTML = `
      <h2 class="fx-h1" style="margin-top:8px">${e(t("ins_heading", "고수온 특약에 가입했나요?"))}</h2>
      <p class="fx-sub">${e(t("ins_sub", "출하 판단과 신고 안내를 계산할 때 써요. 나중에 내 정보에서 바꿀 수 있어요."))}</p>
      ${ui.card(`${ui.chips("ins", OPTS, v.insurance)}
        ${v.insurance === OPTS[0] ? `<span class="fx-label">${e(t("deductible_label", "자기부담금"))}</span>
          ${ui.chips("ded", ["10%", "20%", "30%", "40%"], `${v.deductible}%`)}
          <p class="fx-note">${e(t("deductible_note", "모르면 20%로 계산해요. 가입 증서에서 확인할 수 있어요."))}</p>` : ""}
        ${v.insurance === OPTS[2] ? `<p class="fx-note">${e(t("ins_unknown_note", "모르겠어요는 미가입으로 계산해요."))}</p>` : ""}`, "tight")}
      ${skip()}`;
    ui.onChips(body, "ins", (x) => { v.insurance = x; drawInsurance(); });
    ui.onChips(body, "ded", (x) => { v.deductible = parseInt(x, 10); });
    const map = { [OPTS[0]]: "가입", [OPTS[1]]: "미가입", [OPTS[2]]: "모름" };
    const go = (save) => { if (save && v.insurance) ui.setState({ insurance: map[v.insurance], deductible: v.deductible }); step = 3; draw(); };
    el.querySelector('[data-act="next"]').onclick = () => go(true);
    body.querySelector('[data-act="skip"]').onclick = () => go(false);
  }

  // 3/3 수조 정보 — [시안 없음] IA 기준으로 만든 임시 화면
  function drawTanks(err = {}) {
    const body = mk(footer(t("finish", "시작하기")));
    body.innerHTML = `
      <h2 class="fx-h1" style="margin-top:8px">${e(t("tank_heading", "수조 정보를 넣어 주세요"))}</h2>
      <p class="fx-sub">${e(t("tank_sub", "출하 판단을 계산할 때 써요. 모르는 칸은 비워 두고 나중에 넣어도 돼요."))}</p>
      ${ui.card(`<span class="fx-label">${e(t("grid_label", "1양식동 수조 배치 (행 × 열)"))}</span>
        <div class="fx-grid2">
          ${ui.field({ id: "f-rows", type: "number", value: v.rows, unit: t("rows_unit", "행"), attrs: 'min="1" max="10" inputmode="numeric" aria-label="행"' })}
          ${ui.field({ id: "f-cols", type: "number", value: v.cols, unit: t("cols_unit", "열"), attrs: 'min="1" max="10" inputmode="numeric" aria-label="열"' })}</div>
        <p class="fx-note">${e(t("grid_note", "양식동은 나중에 수조 정보에서 더 넣을 수 있어요."))}</p>`, "tight")}
      ${ui.field({ id: "f-date", type: "date", label: t("date_label", "입식일"), value: v.stockedAt })}
      <div class="fx-grid2">
        ${ui.field({ id: "f-count", type: "number", label: t("count_label", "마릿수"), value: v.count, unit: t("count_unit", "마리"), error: err.count, attrs: 'min="0" inputmode="numeric"' })}
        ${ui.field({ id: "f-weight", type: "number", label: t("weight_label", "평균 무게"), value: v.weight, unit: t("weight_unit", "kg"), error: err.weight, attrs: 'min="0" step="0.1" inputmode="decimal"' })}</div>
      <div class="fx-field"><span class="fx-label">${e(t("thermo_label", "수조 온도계"))} ${ui.badge(t("suggest", "제안"), "grey")}</span>
        <div class="fx-chips seg">${["있음", "없음"].map((x) => `<button type="button" class="fx-chip ${v.thermo === x ? "on" : ""}" data-thermo="${x}" aria-pressed="${v.thermo === x}">${e(t(x === "있음" ? "thermo_yes" : "thermo_no", x))}</button>`).join("")}</div>
        <span class="fx-help">${e(t("thermo_help", "온도계가 없으면 가까운 관측소 수온을 써요"))}</span></div>
      ${skip()}`;
    const read = () => {
      v.rows = Math.max(1, Math.min(10, parseInt(body.querySelector("#f-rows").value, 10) || 1));
      v.cols = Math.max(1, Math.min(10, parseInt(body.querySelector("#f-cols").value, 10) || 1));
      v.stockedAt = body.querySelector("#f-date").value;
      v.count = body.querySelector("#f-count").value;
      v.weight = body.querySelector("#f-weight").value;
    };
    body.querySelectorAll("[data-thermo]").forEach((b) => (b.onclick = () => { read(); v.thermo = b.dataset.thermo; drawTanks(); }));
    const finish = (save) => {
      const area = AREAS.find((a) => a.id === v.area);
      const patch = { onboarded: true, seaArea: v.area, region: area.station };
      if (save) {
        const s = ui.getState();
        const b0 = { ...(s.buildings[0] || { id: 1, name: "1양식동", cells: {} }), rows: v.rows, cols: v.cols,
          defaults: { stockedAt: v.stockedAt, count: v.count ? Number(v.count) : null, weight: v.weight ? Number(v.weight) : null, thermo: v.thermo === "있음" } };
        patch.buildings = [b0, ...s.buildings.slice(1)];
      }
      ui.setState(patch);
      ui.go("/");
    };
    el.querySelector('[data-act="next"]').onclick = () => {
      read();
      const er = {};
      if (v.count !== "" && Number(v.count) < 0) er.count = t("count_err", "0 이상으로 넣어 주세요");
      if (v.weight !== "" && Number(v.weight) <= 0) er.weight = t("weight_err", "0보다 크게 넣어 주세요");
      if (Object.keys(er).length) return drawTanks(er);
      finish(true);
    };
    body.querySelector('[data-act="skip"]').onclick = () => finish(false);
  }

  draw();
}
