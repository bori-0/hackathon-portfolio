// '해역·특약 설정' 화면 (S-29, /s-29) — 특보 해역(주소에서 자동), 고수온 특약 가입·미가입·모르겠어요, 자기부담금 10~40%
// 관련 기능: F-01, F-05, F-08 · 이 화면은 이 파일만 고친다 · 시안: 피그마 15 내 정보 · 해역 · 특약 설정 [IA 추가 12/19]
// 입력: copy/s-29.json · components/ui.js · design/screens/s-29.json  (특약 확인 푸시가 여기로 온다 — IA S-12)
import * as ui from "../components/ui.js";

// 주소 → 특보 해역 · 관측소 (IA S-11 [추정] — 기획서 특보 구역표가 오면 맞춘다)
function seaOf(addr = "") {
  if (/한림|대정|한경|애월/.test(addr)) return { sea: "제주 서부 해역", station: "모슬포" };
  if (/구좌|성산|표선|우도/.test(addr)) return { sea: "제주 동부 해역", station: "성산포" };
  if (/서귀포|남원|안덕|중문/.test(addr)) return { sea: "제주 남부 해역", station: "서귀포" };
  if (/제주시|조천/.test(addr)) return { sea: "제주 북부 해역", station: "제주" };
  return null;
}

export default async function render(el, screen, { t }) {
  const s = ui.getState();
  const farm = ui.currentFarm();
  const addr = s.user?.address || farm?.address || farm?.addr || "";
  const sea = seaOf(addr);
  let ins = s.insurance || "모름";
  let ded = s.deductible ?? 20;
  const body = ui.page(el, { top: ui.topBar({ title: t("title", "해역 · 특약 설정") }), tab: "me" });
  const insHelp = () => ({
    모름: t("ins_help_unknown", "“모르겠어요”로 저장했어요. 수협에 물어보고 나중에 바꿀 수 있어요."),
    가입: t("ins_help_yes", "가입으로 계산해요. 자기부담금을 골라 주세요."),
    미가입: t("ins_help_no", "미가입으로 계산해요."),
  })[ins];
  // 시안: 묶음(제목 → 카드 → 도움말) 사이 20 · 묶음 안 8 · 도움말은 카드 밖
  const group = (label, inner, help = "", helpId = "") =>
    `<div style="display:flex;flex-direction:column;gap:8px"><h2 class="fx-section-title" style="margin:0;color:var(--color-text)">${ui.esc(label)}</h2>${inner}${help || helpId ? `<p class="fx-note" ${helpId ? `id="${helpId}"` : ""} style="font-size:14px">${ui.esc(help)}</p>` : ""}</div>`;
  const segCard = (html) => `<section class="fx-card tight" style="padding:12px">${html.replace('class="fx-chips"', 'class="fx-chips seg"')}</section>`;
  body.innerHTML = `
    ${group(t("sea_label", "특보 해역"), `<section class="fx-card tight" style="padding:16px;gap:6px">
      <div style="display:flex;gap:6px;flex-wrap:wrap">${ui.badge(t("auto", "주소에서 자동"))}${sea ? ui.needsCheck(t("needs_check", "확인 필요")) : ""}</div>
      <b class="fx-h2">${ui.esc(sea ? sea.sea : t("sea_unknown", "주소를 넣으면 해역을 찾아요"))}</b>
      <p class="fx-note">${ui.esc(sea ? t("station", "수온 관측소: {s} · 주소를 바꾸면 함께 바뀌어요").replace("{s}", sea.station) : t("station_none", "내 프로필에서 양식장 주소를 넣어 주세요"))}</p>
    </section>`)}
    ${group(t("ins_label", "고수온 특약 가입"), segCard(ui.chips("ins", [{ value: "가입", label: t("ins_yes", "가입") }, { value: "미가입", label: t("ins_no", "미가입") }, { value: "모름", label: t("ins_unknown", "모르겠어요") }], ins)), insHelp(), "ins-help")}
    ${group(t("ded_label", "자기부담금"), segCard(ui.chips("ded", ["10", "20", "30", "40"].map((v) => ({ value: v, label: v + "%" })), String(ded))), t("ded_help", "보험금 계산에만 써요 · 정확하지 않으면 비워 두세요"))}
    ${ui.btn(t("save", "저장"), { attrs: 'id="save"' })}`;
  body.style.cssText += "gap:20px;padding-top:8px";
  ui.bind(el);
  ui.onChips(body, "ins", (v) => { ins = v; body.querySelector("#ins-help").textContent = insHelp(); });
  ui.onChips(body, "ded", (v) => (ded = +v));
  el.querySelector("#save").onclick = () => {
    ui.setState({ insurance: ins, deductible: ded, ...(sea ? { region: sea.station } : {}) });
    ui.snackbar(t("saved", "저장했어요"));
    ui.back();
  };
}
