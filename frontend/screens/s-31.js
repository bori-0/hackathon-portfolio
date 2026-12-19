// '주소 검색' 화면 (S-31, /s-31) — 회원가입 ②·연동 로그인 ③·내 프로필·양식장 추가에서 연다. 도로명·건물·마을 이름으로 찾고 상세 주소를 넣어 정한다 [피그마 추가 12/19]
// 관련 기능: F-06 (docs/spec/features.md) · 이 화면은 이 파일만 고친다
// 부르는 쪽: ui.go("/s-31", { returnTo: "/a-04", prev: {...되돌릴 값} }) → 정하면 ui.go(returnTo, { ...prev, address, addressDetail })
// [확인 필요] 주소 검색 API가 아직 없어 시연용 주소 목록에서 찾는다
import * as ui from "../components/ui.js";

const DEMO = [
  ["제주특별자치도 서귀포시 남원읍 태위로 [000]", "남원리 [000-0]"],
  ["제주특별자치도 서귀포시 남원읍 태위로 [000]번길 [00]", "위미리 [000-0]"],
  ["제주특별자치도 서귀포시 남원읍 태위로 [000]", "태흥리 [000-0]"],
  ["제주특별자치도 서귀포시 대정읍 하모항구로 [00]", "하모리 [000-0]"],
  ["제주특별자치도 서귀포시 성산읍 일출로 [000]", "성산리 [000-0]"],
  ["제주특별자치도 서귀포시 표선면 표선당포로 [00]", "표선리 [000-0]"],
  ["제주특별자치도 제주시 한림읍 협재리 123", "협재리 123"],
  ["제주특별자치도 제주시 구좌읍 해맞이해안로 [000]", "행원리 [000-0]"],
  ["제주특별자치도 제주시 애월읍 애월해안로 [000]", "애월리 [000-0]"],
];

// 시안(250:83): 검색창 50 · 결과 카드(반경 18, 고른 줄은 옅은 파랑) · 상세 주소 · 작은 안내 → 바로 아래 알약 버튼 50
const CSS = `<style>
.fx-s31 .fx-body { gap: 18px; }
.fx-s31 .fx-input-wrap input { min-height: 50px; border-radius: 14px; font-size: 16px; }
.fx-s31 #f-q { padding-right: 48px; }
.fx-s31 .fx-label { font-size: 14px; }
.fx-s31 .s31-list { border-radius: 18px; }
.fx-s31 .s31-list .fx-row { min-height: 62px; padding: 10px 16px; border-radius: 0; }
.fx-s31 #f-q::-webkit-search-cancel-button { display: none; }
.fx-s31 .s31-list .fx-row-text b { font-size: 14px; }
.fx-s31 .s31-list .fx-row-text small { font-size: 12px; }
.fx-s31 .s31-list .fx-row[aria-selected="true"] { background: var(--alert-pre-bg); }
.fx-s31 .s31-note { font-size: 12px; line-height: 1.4; padding: 0 4px; margin-top: -6px; }
.fx-s31 [data-act="ok"] { min-height: 50px; border-radius: var(--radius-pill); }
</style>`;

export default async function render(el, screen, { t }) {
  const e = ui.esc;
  const p = ui.params();
  const returnTo = p.returnTo || "";
  // prev 없이 값을 바로 넘긴 화면(S-25·S-28)도 그 값을 그대로 돌려준다
  const prev = p.prev || Object.fromEntries(Object.entries(p).filter(([k]) => k !== "returnTo"));
  let q = p.query || "", picked = -1, detail = "";
  const toCaller = (extra) => (returnTo ? ui.go(returnTo, { ...prev, ...(extra || {}) }) : ui.back());

  const body = ui.page(el, { top: ui.topBar({ title: t("title", "주소 검색") }), cls: "fx-s31" });
  el.querySelector("[data-back]").onclick = () => toCaller();
  body.innerHTML = `${CSS}
    <label class="fx-field"><span class="fx-input-wrap">
      <input id="f-q" type="search" value="${e(q)}" placeholder="${e(t("search_ph", "도로명, 건물 이름, 마을 이름"))}" aria-label="${e(t("search_label", "주소 검색"))}" enterkeyhint="search">
      <span class="fx-unit" style="color:var(--color-text)">${ui.icon("search")}</span></span></label>
    <div data-results></div>
    <div class="fx-field"><span class="fx-label" style="padding-left:4px">${e(t("detail_label", "상세 주소"))} ${ui.badge(t("optional", "선택"), "grey")}</span>
      <span class="fx-input-wrap"><input id="f-detail" placeholder="${e(t("detail_ph", "예: 양식장 동 · 호수"))}"></span></div>
    <p class="fx-note s31-note">${e(t("note", "도로명이나 건물 이름, 마을 이름으로 찾을 수 있어요. 찾은 주소로 특보 해역과 수온 관측소를 정해요."))}</p>
    ${ui.btn(t("confirm", "이 주소로 정하기"), { attrs: 'data-act="ok" disabled' })}`;
  const box = body.querySelector("[data-results]"), ok = el.querySelector('[data-act="ok"]');
  let list = [];

  function drawResults() {
    const words = q.trim().split(/\s+/).filter(Boolean);
    list = words.length ? DEMO.filter(([road, lot]) => words.every((w) => (road + " " + lot).includes(w))) : [];
    if (picked >= list.length) picked = -1;
    box.innerHTML = !words.length ? "" : list.length
      ? ui.card(list.map(([road, lot], i) => `<button type="button" class="fx-row" data-i="${i}" role="option" aria-selected="${i === picked}">
          <span class="fx-row-text"><b>${e(road)}</b><small>${e(t("lot", "지번"))} ${e(lot)}</small></span></button>`).join(""), "flat s31-list")
      : `<p class="fx-empty">${e(t("empty", "찾는 주소가 없어요. 도로명이나 마을 이름으로 다시 찾아 주세요."))}</p>`;
    box.querySelectorAll("[data-i]").forEach((b) => (b.onclick = () => { picked = +b.dataset.i; drawResults(); }));
    ok.disabled = picked < 0;
  }
  const input = body.querySelector("#f-q");
  input.oninput = () => { q = input.value; picked = -1; drawResults(); };
  body.querySelector("#f-detail").oninput = (ev) => { detail = ev.target.value.trim(); };
  ok.onclick = () => { if (picked >= 0) toCaller({ address: list[picked][0], addressDetail: detail }); };
  drawResults();
  input.focus();
}
