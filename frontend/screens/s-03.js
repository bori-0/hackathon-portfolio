// '지금 출하할까, 더 키울까' 화면 (S-03, /s-03) — 1단계 특약 → 2단계 지금 가격 → 3단계 나중 가격 → 결정 카드. 피그마: 08 출하 판단
// 관련 기능: F-03 · 쓰는 API: shipment — 계산은 코드가 하고, 확인 안 된 값은 '확인 필요'로 둔다 (N-01). 판단은 어가가 한다
import * as ui from "../components/ui.js";

const STEP_WON = 500;
// 시안(08 출하 판단) 크기: 값 칩 3칸 · 질문 카드 여백 20 · 선택지 72(왼쪽 라디오) · 가격 40/300 · ± 버튼 52
const CSS = `
.s03 .fx-step { color: var(--color-primary); font-weight: 800; }
.s03 .fx-stepper span { height: 5px; }
.s03 .fx-body { gap: 12px; }
.s03 .s03-chips { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.s03 .s03-chip { justify-self: start; display: inline-flex; align-items: center; min-height: 28px; padding: 0 12px; border-radius: var(--radius-pill); font-size: 12px; font-weight: 800; color: var(--color-text); background: var(--color-bg); border: 1px solid var(--color-border); white-space: nowrap; }
.s03 .s03-chip.empty { font-weight: 500; color: var(--color-border-strong); border: 1px dashed var(--color-border); }
.s03 .s03-q { padding: 28px 20px 24px; gap: 0; border-radius: 24px; }
.s03 .s03-q .lv { font-size: 13px; font-weight: 800; color: var(--color-primary); }
.s03 .s03-q h1 { font-size: 21px; font-weight: 800; line-height: 1.35; margin-top: 2px; }
.s03 .s03-q .d { font-size: 12px; color: var(--color-text-muted); }
.s03 .s03-opts { display: flex; flex-direction: column; gap: 10px; margin: 20px 0 18px; }
.s03 .s03-opt { display: flex; align-items: center; gap: 14px; min-height: 70px; padding: 10px 16px; border: 1px solid var(--color-border); border-radius: 14px; background: var(--color-bg); font: inherit; color: var(--color-text); text-align: left; cursor: pointer; }
.s03 .s03-opt[aria-checked="true"] { border: 2px solid var(--color-primary); background: var(--alert-pre-bg); padding: 9px 15px; }
.s03 .s03-opt .rd { flex: none; width: 22px; height: 22px; border-radius: 50%; border: 1.5px solid var(--color-border-strong); display: flex; align-items: center; justify-content: center; background: var(--color-bg); }
.s03 .s03-opt[aria-checked="true"] .rd { border: 2px solid var(--color-primary); }
.s03 .s03-opt[aria-checked="true"] .rd::after { content: ""; width: 10px; height: 10px; border-radius: 50%; background: var(--color-primary); }
.s03 .s03-opt .t { display: flex; flex-direction: column; gap: 2px; }
.s03 .s03-opt b { font-size: 16px; font-weight: 800; }
.s03 .s03-opt small { font-size: 12px; color: var(--color-text-muted); }
.s03 .s03-hint { font-size: 11px; letter-spacing: -0.2px; color: var(--color-text-muted); word-break: keep-all; }
.s03 .s03-price { display: flex; align-items: center; justify-content: space-between; margin: 24px 0 26px; }
.s03 .s03-price button { width: 52px; height: 52px; border-radius: 50%; border: 1px solid var(--color-border); background: var(--color-bg); color: var(--color-text); font-size: 24px; cursor: pointer; display: flex; align-items: center; justify-content: center; }
.s03 .s03-price button.plus { background: var(--color-primary); border-color: var(--color-primary); color: var(--color-bg); }
.s03 .s03-price output { display: block; font-size: 40px; font-weight: 300; line-height: 1.1; font-variant-numeric: tabular-nums; letter-spacing: -1px; }
.s03 .s03-price .u { font-size: 12px; color: var(--color-text-muted); }
.s03 .fx-bottom .fx-btn { border-radius: var(--radius-pill); }
.s03 .fx-bottom .fx-btn.secondary { border-color: var(--color-border-strong); }
.s03 .fx-bottom .fx-btn.secondary.narrow { flex: 0 0 116px; }
.s03 .fx-bottom .fx-btn[disabled] { background: var(--color-bg); border-color: var(--color-border); color: var(--color-border-strong); }
.s03 .s03-card { padding: 20px 20px 16px; gap: 0; align-items: stretch; text-align: center; }
.s03 .s03-card .chip { align-self: center; font-size: 12px; font-weight: 800; padding: 3px 10px; border-radius: var(--radius-pill); background: var(--color-tint); }
.s03 .s03-card .rate { display: flex; align-items: center; justify-content: center; gap: 6px; margin-top: 6px; }
.s03 .s03-card .rate b { font-size: 18px; font-weight: 800; }
.s03 .s03-card .rate .n { font-size: 56px; font-weight: 300; line-height: 1; letter-spacing: -1px; }
.s03 .s03-card .rate .p { font-size: 20px; font-weight: 500; }
.s03 .s03-card .cnt { font-size: 13px; color: var(--color-text-muted); margin-top: 2px; }
.s03 .s03-card .lines { font-size: 16px; font-weight: 800; line-height: 1.5; margin-top: 8px; }
.s03 .s03-bar { position: relative; height: 12px; border-radius: var(--radius-pill); display: flex; overflow: visible; margin-top: 22px; }
.s03 .s03-bar .l { background: color-mix(in srgb, var(--temp-bar-pre) 70%, var(--caution-bg)); border-radius: var(--radius-pill) 0 0 var(--radius-pill); }
.s03 .s03-bar .r { background: color-mix(in srgb, var(--caution-fg) 28%, var(--caution-bg)); border-radius: 0 var(--radius-pill) var(--radius-pill) 0; }
.s03 .s03-bar .line { position: absolute; top: -4px; bottom: -4px; width: 2px; background: var(--color-text); }
.s03 .s03-bar .dot { position: absolute; top: 50%; width: 20px; height: 20px; margin: -10px 0 0 -10px; border-radius: 50%; background: var(--color-bg); border: 2px solid var(--color-primary); }
.s03 .s03-ticks { display: flex; justify-content: space-between; font-size: 11px; color: var(--color-text-muted); margin-top: 8px; }
.s03 .s03-card .bn { font-size: 11px; color: var(--color-text-muted); text-align: left; margin-top: 4px; }
.s03 .s03-card .pr { font-size: 13px; color: var(--color-text-muted); border-top: 1px solid var(--color-border); padding-top: 14px; margin-top: 12px; }
.s03 .s03-used { padding: 20px 20px 16px; gap: 0; }
.s03 .s03-used .hd { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
.s03 .s03-used .hd b { font-size: 15px; font-weight: 800; }
.s03 .s03-used .fx-badge { font-size: 11px; min-height: 22px; }
.s03 .s03-used .fx-kv { padding: 8px 0; font-size: 13px; border: 0; }
.s03 .s03-used .fx-kv > span:last-child { font-weight: 800; font-size: 13.5px; }
.s03 .s03-used .fx-box-note { font-size: 12px; letter-spacing: -0.3px; padding: 12px 8px; margin-top: 8px; text-align: center; white-space: nowrap; }
.s03 .s03-opt2 { padding: 16px 12px; gap: 4px; text-align: center; border-radius: 18px; }
.s03 .s03-opt2 b { font-size: 15px; font-weight: 800; }
.s03 .s03-opt2 p { font-size: 12px; color: var(--color-text-muted); line-height: 1.5; word-break: keep-all; max-width: 104px; margin: 0 auto; }
.s03-gs { gap: 10px; padding-top: 12px; }
.s03-gs h2 { font-size: 21px; }
.s03-gs p { font-size: 14px; color: var(--color-text); letter-spacing: -0.3px; margin-bottom: 4px; }
.s03-gs .fx-btn { border-radius: var(--radius-pill); }
.s03-gs .fx-btn.secondary { border-color: var(--color-border-strong); }
.s03 #again { border-radius: var(--radius-pill); border-color: var(--color-border-strong); }
/* 시안(08 결정 카드): API 근거·출처는 작게 (지우지 않음) · 출하 입력은 옅은 틴트 상자 안 */
.s03 .s03-used .s03-hint { margin-top: 8px; }
.s03 .s03-basis { display: flex; flex-direction: column; gap: 6px; margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--color-border); }
.s03 .s03-basis .fx-note { font-size: 11px; line-height: 1.55; color: var(--color-text-muted); word-break: keep-all; margin: 0; }
.s03 .s03-basis .fx-note b { color: var(--color-text); }
.s03 .s03-ship { padding: 18px 18px 16px; gap: 6px; border: 1px solid var(--color-primary); background: var(--alert-pre-bg); border-radius: 18px; }
.s03 .s03-ship > b { font-size: 15px; font-weight: 800; }
.s03 .s03-ship > p { font-size: 12px; color: var(--color-text-muted); line-height: 1.5; word-break: keep-all; margin-bottom: 6px; }
.s03 .s03-ship .fx-btn { border-radius: var(--radius-pill); min-height: 44px; }
`;
if (!document.getElementById("css-s-03")) document.head.insertAdjacentHTML("beforeend", `<style id="css-s-03">${CSS}</style>`);

export default async function render(el, screen, { APIS, call, t }) {
  const st = ui.getState();
  const v = {
    step: 1,
    ins: st.insurance === "가입" ? "있음" : "없음", // 모르겠어요는 미가입(특약 없음)으로 계산
    now: null, later: null,
    nowEx: 15000, laterEx: 18000, // 시안의 시연용 예시 값
  };
  const tank = t("tank_example", "[3번 수조]");

  // 값 칩: 그 단계를 지나야 채워진다 (시안: 3단계에서 '나중 —')
  function chips() {
    const c = (on, label) => `<span class="s03-chip ${on ? "" : "empty"}">${ui.esc(label)}</span>`;
    return `<div class="s03-chips">${c(v.step > 1, v.step > 1 ? t(v.ins === "있음" ? "ins_yes" : "ins_no", v.ins === "있음" ? "특약 있음" : "특약 없음") : t("chip_ins", "특약 —"))}
      ${c(v.step > 2, v.step > 2 ? t("chip_now_v", "지금 {v}원").replace("{v}", ui.fmt(v.now)) : t("chip_now", "지금 —"))}
      ${c(false, false ? t("chip_later_v", "나중 {v}원").replace("{v}", ui.fmt(v.later)) : t("chip_later", "나중 —"))}</div>`;
  }

  function wizard() {
    const top = ui.topBar({ title: t("wizard_title", "출하 판단"), close: true, step: `${v.step} / 3` });
    const isLast = v.step === 3;
    const bottom = `${ui.btn(t("prev", "이전"), { kind: "secondary narrow", full: false, attrs: `id="prev" ${v.step === 1 ? "disabled" : ""}` })}${ui.btn(isLast ? t("see_card", "결정 카드 보기") : t("next", "다음"), { attrs: 'id="next"' })}`;
    const body = ui.page(el, { top: top + `<div style="padding:0 16px 8px">${ui.stepper(v.step, 3)}</div>`, bottom, cls: "s03" });
    let inner = "";
    if (v.step === 1) {
      const opt = (val, title, desc) => `<button class="s03-opt" role="radio" aria-checked="${v.ins === val}" data-ins="${val}"><span class="rd" aria-hidden="true"></span>
        <span class="t"><b>${ui.esc(title)}</b><small>${ui.esc(desc)}</small></span></button>`;
      inner = `<span class="lv">${ui.esc(t("step1", "1단계"))}</span>
        <h1>${ui.esc(t("q1", "양식 재해보험 특약이 있나요?"))}</h1>
        <p class="d">${ui.esc(t("q1_desc", "물고기가 죽었을 때 받는 돈을 계산할 때 써요"))}</p>
        <div role="radiogroup" class="s03-opts">
          ${opt("없음", t("ins_no", "특약 없음"), t("ins_no_desc", "재해 복구 지원 기준 [금액]으로 계산해요"))}
          ${opt("있음", t("ins_yes", "특약 있음"), t("ins_yes_desc", "가입한 특약 보장 금액으로 계산해요"))}</div>
        <p class="s03-hint">${ui.esc(t("q1_hint", "잘 모르겠으면 '특약 없음'으로 두세요. 내 정보에서 바꿀 수 있어요."))}</p>`;
    } else {
      const key = v.step === 2 ? "now" : "later";
      if (v[key] == null) v[key] = v[key + "Ex"];
      inner = `<span class="lv">${ui.esc(t(`step${v.step}`, `${v.step}단계`))}</span>
        <h1>${ui.esc(v.step === 2 ? t("q2", "지금 팔면 얼마 받나요?") : t("q3", "더 키워서 팔면 얼마 받나요?"))}</h1>
        <p class="d">${ui.esc(v.step === 2 ? t("q2_desc", "{tank} · 출하 크기(전장 30cm · 500g 이상)").replace("{tank}", tank) : t("q3_desc", "{tank} · [출하 예정 시기]에 팔 때 예상 값").replace("{tank}", tank))}</p>
        <div class="s03-price"><button id="minus" aria-label="${ui.esc(t("minus", "500원 내리기"))}">−</button>
          <div class="center"><output id="price">${ui.fmt(v[key])}</output><div class="u">${ui.esc(t("unit", "원 / kg"))}</div></div>
          <button class="plus" id="plus" aria-label="${ui.esc(t("plus", "500원 올리기"))}">+</button></div>
        <p class="s03-hint">${ui.esc(t("price_hint", "가격 조절 · 시연용 예시 값"))}</p>`;
    }
    body.innerHTML = chips() + ui.card(inner, "s03-q");
    ui.bind(el);
    body.querySelectorAll("[data-ins]").forEach((b) => (b.onclick = () => { v.ins = b.dataset.ins; wizard(); }));
    const key = v.step === 2 ? "now" : "later";
    body.querySelector("#minus")?.addEventListener("click", () => { v[key] = Math.max(0, v[key] - STEP_WON); body.querySelector("#price").textContent = ui.fmt(v[key]); });
    body.querySelector("#plus")?.addEventListener("click", () => { v[key] += STEP_WON; body.querySelector("#price").textContent = ui.fmt(v[key]); });
    el.querySelector("#prev").onclick = () => { if (v.step > 1) { v.step--; wizard(); } };
    el.querySelector("#next").onclick = () => { if (v.step < 3) { v.step++; wizard(); } else decision(); };
  }

  async function decision() {
    const body = ui.page(el, { top: ui.topBar({ title: t("card_title", "결정 카드") }), tab: "home", cls: "s03" });
    body.innerHTML = `<div class="fx-skeleton" style="height:320px"></div>`;
    // 서버 계산(있으면): 죽을 때 받는 돈(원/kg)과 출처를 받는다
    const farm = ui.currentFarm();
    const res = await call(APIS.shipment, { body: { farm_id: st.farmId, fish_count: 5000, avg_weight_kg: 1.2 } }).catch(() => null);
    const live = res && !res.mock && Array.isArray(res.data?.options);
    const dead = null; // 죽을 때 받는 돈: 특약·지원 기준 자료가 확정되지 않아 계산하지 않는다 (확인 필요)
    const rate = dead != null && v.later > dead ? Math.round(((v.later - v.now) / (v.later - dead)) * 100) : null;
    const rateTxt = rate == null ? "[00]" : String(Math.max(0, rate));
    const nc = ui.needsCheck(t("needs_check", "확인 필요"));
    const insLabel = v.ins === "있음" ? t("ins_yes", "특약 있음") : t("ins_no", "특약 없음");
    const pos = rate == null ? 50 : Math.min(95, Math.max(5, rate));

    body.innerHTML = `
      ${ui.card(`<span class="chip">${ui.esc(t("line_chip", "손익 기준선 · {tank}").replace("{tank}", tank))}</span>
        <p class="rate"><b>${ui.esc(t("dead", "폐사"))}</b><span class="n num">${ui.esc(rateTxt)}</span><span class="p">%</span></p>
        <p class="cnt">${ui.esc(t("count_line", "현재 [0]마리 기준 약 [0]마리"))}</p>
        <p class="lines">${ui.esc(t("line_1", "더 키우는 동안 이보다 많이 죽을 것 같으면"))}<br>${ui.esc(t("line_2", "지금 출하가 나아요"))}</p>
        <div class="s03-bar" aria-hidden="true"><span class="l" style="flex:${pos}"></span><span class="r" style="flex:${100 - pos}"></span><span class="line" style="left:calc(${pos}% - 1px)"></span><span class="dot" style="left:${Math.round(pos * 0.6)}%"></span></div>
        <div class="s03-ticks"><span>${ui.esc(t("bar_l", "폐사 0%"))}</span><span>${ui.esc(t("bar_m", "기준선 {r}%").replace("{r}", rateTxt))}</span><span>${ui.esc(t("bar_r", "더 많이 죽을 때"))}</span></div>
        <p class="bn">${ui.esc(t("bar_note", "폐사율은 예측하지 않아요 · 막대 위치는 시연용"))}</p>
        <p class="pr">${ui.esc(t("principle", "계산은 앱이, 판단은 어가가 해요."))}</p>`, "s03-card")}
      ${ui.card(`<div class="hd"><b>${ui.esc(t("used", "계산에 쓴 값"))}</b>${ui.badge(t("method", "계산 방식 [미정]"), "warn")}</div>
        <div class="fx-kv"><span>${ui.esc(t("now_price", "지금 가격"))}</span><span class="num">${ui.fmt(v.now)} ${ui.esc(t("won_kg", "원/kg"))}</span></div>
        <div class="fx-kv"><span>${ui.esc(t("later_price", "나중 가격 ([출하 예정 시기])"))}</span><span class="num">${ui.fmt(v.later)} ${ui.esc(t("won_kg", "원/kg"))}</span></div>
        <div class="fx-kv"><span>${ui.esc(t("dead_price", "죽을 때 받는 돈 ({ins})").replace("{ins}", insLabel))}</span><span>[${ui.esc(t("amount", "금액"))}] ${ui.esc(t("won_kg", "원/kg"))}</span></div>
        <p class="fx-box-note">${ui.esc(t("formula", "(나중 가격 − 지금 가격) ÷ (나중 가격 − 죽을 때 받는 돈)"))}</p>
        <p class="s03-hint">${ui.esc(t("unconfirmed", "[ ] 값은 아직 확인 필요예요"))}</p>
        ${live ? `<div class="s03-basis">` + res.data.options.map((o) => `<p class="fx-note"><b>${ui.esc(o.choice)}</b> · ${ui.esc(o.basis)} ${o.needs_check ? nc : ""}</p>`).join("") + (res.data.note ? `<p class="fx-note">${ui.esc(res.data.note)}</p>` : "") + `</div>` : ""}`, "s03-used")}
      <div class="fx-grid2">${ui.card(`<b>${ui.esc(t("opt_now", "지금 출하"))}</b><p>${ui.esc(t("opt_now_d", "지금 가격으로 바로 팔아요"))}</p>`, "s03-opt2")}
        ${ui.card(`<b>${ui.esc(t("opt_keep", "더 키우기"))}</b><p>${ui.esc(t("opt_keep_d", "폐사가 {r}%보다 적을 때 유리해요").replace("{r}", rateTxt))}</p>`, "s03-opt2")}</div>
      ${ui.card(`<b>${ui.esc(t("ship_box_t", "지금 출하하기로 했다면"))}</b><p>${ui.esc(t("ship_box_d", "고른 수조의 마릿수를 줄이고 출하 기록을 남겨요. 저장하면 기록 › 입식 · 출하에 남아요."))}</p>
        ${ui.btn(t("ship_input", "출하 입력하기"), { attrs: 'id="ship"' })}`, "s03-ship")}
      ${ui.btn(t("again", "가격 다시 입력"), { kind: "secondary", attrs: 'id="again"' })}`;
    ui.bind(el);
    body.querySelector("#again").onclick = () => { v.step = 1; wizard(); };
    // IA: [출하 입력하기] → S-22 (결정은 어가가 한다. 앱은 입력 화면만 연다)
    body.querySelector("#ship").onclick = () => (ui.isGuest() ? ui.guestGate(t) : ui.go("/s-22", { mode: "출하", fromDecision: true }));
    if (ui.isGuest()) guestSheet();
    void farm;
  }

  // 게스트 · 저장하려 할 때 (아래 시트)
  function guestSheet() {
    const d = document.createElement("div");
    d.className = "fx-dim bottom";
    d.innerHTML = `<div class="fx-modal s03-gs" role="dialog" aria-modal="true" aria-labelledby="gs">
      <h2 id="gs">${ui.esc(t("guest_t1", "회원가입하면"))}<br>${ui.esc(t("guest_t2", "수조 정보가 저장돼요"))}</h2>
      <p>${ui.esc(t("guest_d", "지금 넣은 마릿수와 가격은 가입 뒤에도 그대로 이어져요."))}</p>
      ${ui.btn(t("guest_ok", "회원가입하고 저장하기"), { attrs: 'id="gsOk"' })}${ui.btn(t("guest_cancel", "계속 둘러보기"), { kind: "secondary", attrs: 'id="gsNo"' })}</div>`;
    document.body.append(d);
    d.querySelector("#gsOk").onclick = () => { d.remove(); ui.go("/a-04"); };
    d.querySelector("#gsNo").onclick = () => d.remove();
  }

  wizard();
}
