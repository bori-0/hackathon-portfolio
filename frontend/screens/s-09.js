// '신고 안내 · 특약 없음' 화면 (S-09, /s-09) — 피해 입력 → 읍·면·동 신고 → 시·군 신고(재난 종료일 + 10일) → 서류
// 관련 기능: F-05 (docs/spec/features.md) · 피그마 '개선안 · S-09·S-10 신고 안내' 1~4단계. S-10(특약 있음)도 이 파일의 renderReport를 쓴다
// 입력: copy/s-09.json · design/screens/s-09.json · API report_guide · 금액은 데이터가 없어 지어내지 않고 '확인 필요'로 둔다 (N-01)
import * as ui from "../components/ui.js";

const DEMO_END = "2026-12-15";
// 시안(12·13 · 개선안 S-09·S-10) 크기: 기한 카드 패딩 18/20 · 단계 동그라미 34 · 단계 카드 패딩 20 · 칸 이름 13 · 입력 48
// 큰 숫자 상자 24/800 · 이전·다음 버튼은 카드 바로 아래 알약 52 (S-10도 이 스타일을 쓴다)
const CSS = `
.s09 .fx-body { gap: 14px; padding-top: 4px; padding-bottom: 32px; }
.s09 .s09-dd { flex-direction: row; align-items: center; gap: 16px; padding: 18px 20px; border-radius: 18px; }
.s09 .s09-dd small { font-size: 12px; color: var(--color-text-muted); }
.s09 .s09-dd .fx-dday { font-size: 40px; font-weight: 300; line-height: 1.1; }
.s09 .s09-dd b { font-size: 15px; font-weight: 800; }
.s09 .fx-steps li { font-size: 12px; gap: 6px; }
.s09 .fx-steps li::before { top: 17px; height: 2px; }
.s09 .fx-steps li span { width: 34px; height: 34px; border: 2px solid var(--color-border); font-size: 15px; font-weight: 600; color: var(--color-text); }
.s09 .fx-steps li.done span { border-color: var(--color-primary); color: var(--color-primary); }
.s09 .fx-steps li.on span { border-color: var(--color-primary); color: var(--color-bg); }
.s09 .s09-card { padding: 20px; border-radius: 18px; gap: 14px; }
.s09 .s09-card > h2 { font-size: 19px; font-weight: 800; }
.s09 .fx-label { font-size: 13px; font-weight: 500; color: var(--color-text-muted); }
.s09 .fx-label small { font-size: 12px; font-weight: 500; color: var(--color-text-muted); opacity: .8; }
.s09 .fx-field { gap: 6px; }
.s09 .fx-input-wrap input { min-height: 48px; font-size: 15px; padding: 0 14px; }
.s09 .fx-input-wrap input[readonly] { background: var(--color-bg); }
.s09 .fx-chips.seg { border-radius: var(--radius-pill); padding: 4px; }
.s09 .fx-chips.seg .fx-chip { border-radius: var(--radius-pill); min-height: 42px; font-size: 14px; font-weight: 600; }
.s09 .fx-chips.seg .fx-chip.on { font-weight: 800; }
.s09 .s09-box { border-radius: 16px; padding: 14px 16px; display: flex; flex-direction: column; gap: 2px; background: var(--color-tint); }
.s09 .s09-box.pre { background: var(--alert-pre-bg); }
.s09 .s09-box .k { display: flex; justify-content: space-between; align-items: center; font-size: 12px; font-weight: 700; color: var(--color-primary); }
.s09 .s09-box .v { font-size: 24px; font-weight: 800; line-height: 1.35; font-variant-numeric: tabular-nums; }
.s09 .s09-box .d { font-size: 12px; color: var(--color-text-muted); line-height: 1.5; }
.s09 .s09-note { font-size: 12px; color: var(--color-text-muted); line-height: 1.5; }
.s09 .s09-src { font-size: 11px; color: var(--color-text-muted); line-height: 1.5; margin-top: -6px; }
.s09 .s09-q { font-size: 14px; font-weight: 700; color: var(--color-text); }
.s09 .s09-rec { border: 1px solid var(--color-border); border-radius: 16px; padding: 14px 16px; display: flex; flex-direction: column; gap: 6px; }
.s09 .s09-rec .h { display: flex; justify-content: space-between; align-items: center; }
.s09 .s09-rec .h b { font-size: 15px; }
.s09 .s09-rec p { font-size: 14px; }
.s09 .s09-pill { min-height: 42px; border-radius: var(--radius-pill); border: 1px solid var(--color-border-strong); background: var(--color-bg); font: inherit; font-size: 15px; font-weight: 700; color: var(--color-text); cursor: pointer; width: 100%; margin-top: 4px; }
.s09 .s09-demo { align-self: flex-start; min-height: 30px; padding: 0 12px; border-radius: var(--radius-pill); border: 1px solid var(--color-border-strong); background: var(--color-bg); font: inherit; font-size: 13px; font-weight: 700; color: var(--color-text); cursor: pointer; }
.s09 .s09-doc { border: 1px solid var(--color-border); border-radius: 12px; padding: 0 16px; }
.s09 .s09-doc .fx-check { min-height: 62px; padding: 10px 0; }
.s09 .s09-doc .fx-box { width: 22px; height: 22px; border-radius: 6px; }
.s09 .s09-doc .fx-check-text { font-size: 15px; font-weight: 700; }
.s09 .s09-doc .fx-check-text small { font-size: 12px; font-weight: 500; }
.s09 .s09-docs { display: flex; flex-direction: column; gap: 10px; }
.s09 .s09-dis { background: var(--color-tint); border-radius: 16px; padding: 16px; display: flex; flex-direction: column; gap: 6px; }
.s09 .s09-dis .h { display: flex; justify-content: space-between; align-items: center; }
.s09 .s09-dis .h b { font-size: 15px; }
.s09 .s09-dis .h span { font-size: 12px; font-weight: 700; color: var(--color-primary); }
.s09 .s09-dis p { font-size: 12px; color: var(--color-text-muted); line-height: 1.5; }
.s09 .s09-ins { display: flex; justify-content: space-between; align-items: center; background: var(--alert-pre-bg); border-radius: 12px; padding: 12px 14px; font-size: 14px; font-weight: 700; }
.s09 .s09-ins span:last-child { font-size: 12px; color: var(--color-primary); }
.s09 .s09-sup { border: 1px solid var(--color-border); border-radius: 16px; padding: 16px; display: flex; flex-direction: column; gap: 8px; }
.s09 .s09-sup .k { font-size: 12px; font-weight: 700; color: var(--color-primary); }
.s09 .s09-sup .pills { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 13px; }
.s09 .s09-sup .pills span.p { border: 1px solid var(--color-border); border-radius: var(--radius-pill); padding: 2px 10px; background: var(--color-tint); }
.s09 .s09-sup .v { font-size: 24px; font-weight: 800; }
.s09 .s09-nav { display: flex; gap: 8px; }
.s09 .s09-nav .fx-btn { border-radius: var(--radius-pill); }
.s09 .s09-nav #b-prev { flex: 0 0 116px; border-color: var(--color-border-strong); }
.s09 .s09-nav #b-next { flex: 1; }
`;
if (!document.getElementById("css-s-09")) document.head.insertAdjacentHTML("beforeend", `<style id="css-s-09">${CSS}</style>`);

// 가장 최근 폐사 기록 (없으면 null)
export function latestMortality() {
  const rs = (ui.getState().records || []).filter((r) => r.kind === "폐사");
  return rs.sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")))[0] || null;
}

export function renderReport(el, screen, { APIS, call, t }, withIns) {
  const me = withIns ? "/s-10" : "/s-09";
  const st = ui.getState();
  // 특약 여부에 맞는 화면으로 (가입이면 S-10)
  if (!withIns && st.insurance === "가입" && !ui.params().manual) return ui.go("/s-10", ui.params());

  const p = ui.params();
  const rec = latestMortality();
  const ex = !rec; // 기록이 없으면 피그마 예시 값을 '예시'로 보여 준다
  const form = {
    step: p.step || 1,
    date: p.date ?? rec?.date ?? "",
    scale: p.scale ?? (rec ? `${rec.fish || t("fish_default", "광어")} ${ui.fmt(rec.count)}${t("unit_fish", "마리")}` : t("ex_scale", "광어 30마리")),
    insurer: p.insurer ?? st.insurer ?? "",
    payout: p.payout ?? st.reports?.insurance ?? "",
    endDate: p.endDate ?? st.reports?.endDate ?? "",
  };
  let guide = null; // report_guide 응답

  const save = (patch) => ui.setState((s) => ({ reports: { ...s.reports, ...patch } }));
  const docs = () => ui.getState().reports?.docs || {};

  async function loadGuide() {
    if (!form.endDate) return;
    try {
      const { data } = await call(APIS.report_guide, { query: { farm_id: String(ui.currentFarm()?.id || 1), end_date: form.endDate } });
      guide = Array.isArray(data?.steps) ? data.steps : null;
    } catch { guide = null; }
    // 기록(S-08)의 '신고 남은 기한'도 같은 값을 쓰도록 남겨 둔다
    const c = (guide || []).find((x) => /시·군/.test(x.office || ""));
    save({ cityDaysLeft: typeof c?.days_left === "number" ? c.days_left : null, cityDaysFor: form.endDate });
  }

  // 신고처별 규칙(report_guide). 남은 기한은 백엔드가 계산한 days_left를 그대로 쓰고, API가 안 되면 화면 계산(종료일 + 10일)으로 대신한다
  const stepOf = (re) => (guide || []).find((s) => re.test(s.office || ""));
  const cityStep = () => stepOf(/시·군/);
  const cityLeft = () => {
    if (!form.endDate) return null;
    const c = cityStep();
    return typeof c?.days_left === "number" ? c.days_left : ui.dday(form.endDate, 10);
  };
  const src = (s) => (s?.source ? `<p class="s09-src">${ui.esc(t("source", "출처"))}: ${ui.esc(s.source)}</p>` : "");

  function ddayCard() {
    const n = cityLeft();
    const done = ui.getState().reports?.city;
    const d = done ? t("dday_done", "신고했어요") : n == null ? t("dday_ph", "D-[0]") : n < 0 ? t("dday_over", "기한 지남") : `D-${n}`;
    return `<section class="fx-card s09-dd">
      <div style="flex:none"><small>${ui.esc(t("dday_label", "시·군 신고까지"))}</small>
        <div class="fx-dday" style="${done ? "opacity:.45" : ""}">${ui.esc(d)}</div></div>
      <div style="width:1px;align-self:stretch;background:var(--color-border)"></div>
      <div style="flex:1;display:flex;flex-direction:column;gap:4px;align-items:flex-start">
        <span>${ui.badge(t("tag_record", "피해 기록"), "warn")} ${ex ? ui.example() : ""}</span>
        <b>${ui.esc(rec ? `${rec.fish || t("fish_default", "광어")} ${ui.fmt(rec.count)}${t("unit_fish", "마리")} ${t("kind_dead", "폐사")}` : t("ex_record", "광어 30마리 폐사"))}</b>
        <small>${ui.esc(rec?.date || t("ph_date", "[날짜]"))} ${ui.esc(t("recorded", "기록"))}</small>
      </div></section>`;
  }

  function steps() {
    const names = [t("st1", "피해 입력"), t("st2", "읍·면·동"), t("st3", "시·군"), t("st4", "서류")];
    return `<ol class="fx-steps" aria-label="${ui.esc(t("steps_label", "신고 단계"))}">${names
      .map((n, i) => {
        const k = i + 1, cls = k < form.step ? "done" : k === form.step ? "on" : "";
        return `<li class="${cls}" ${k === form.step ? 'aria-current="step"' : ""}><span>${k < form.step ? ui.icon("check", { size: 16 }) : k}</span>${ui.esc(n)}</li>`;
      }).join("")}</ol>`;
  }

  const seg = (name, opts, sel) => `<div class="fx-chips seg" role="radiogroup" data-chips="${name}">${opts
    .map((o) => `<button type="button" class="fx-chip ${o.v === sel ? "on" : ""}" role="radio" aria-checked="${o.v === sel}" data-value="${o.v}">${ui.esc(o.l)}</button>`).join("")}</div>`;

  function step1() {
    return ui.card(`<h2>${ui.esc(t("s1_title", "① 피해 정보 확인"))}</h2>
      <div class="fx-grid2">
        ${ui.field({ id: "f-date", label: t("f_date", "피해 날짜"), type: "date", value: form.date, placeholder: t("ph_date", "[날짜]") })}
        ${ui.field({ id: "f-scale", label: t("f_scale", "어종 · 규모"), value: form.scale })}
      </div>
      <span class="fx-label">${ui.esc(t("f_ins", "양식수산물 재해보험"))}</span>
      ${seg("ins", [{ v: "no", l: t("ins_no", "미가입") }, { v: "yes", l: t("ins_yes", "가입") }], withIns ? "yes" : "no")}
      ${withIns ? "" : `<p class="s09-note">${ui.esc(t("ins_note", "모르면 '미가입'으로 안내해요. 가입했다면 수협 준비 자료도 함께 보여 드려요."))}</p>`}
      ${withIns ? `${ui.field({ id: "f-insurer", label: t("f_insurer", "보험사"), value: form.insurer, placeholder: t("ph_insurer", "보험사 이름 입력") }).replace('</span>', ` <small>${ui.esc(t("optional", "선택"))}</small></span>`)}
        <div class="s09-ins"><span>${ui.esc(t("special_label", "고수온 특약 가입"))}</span><span>${ui.esc(t("special_yes", "있음"))}</span></div>` : ""}`, "s09-card");
  }

  function step2() {
    const town = (guide || []).find((s) => /읍|면|동/.test(s.office || "")) || guide?.[0];
    const reported = !!ui.getState().reports?.town;
    return ui.card(`<h2>${ui.esc(t("s2_title", "② 읍·면·동 신고"))}</h2>
      <div class="s09-box pre"><div class="k">${ui.esc(t("deadline", "신고 기한"))}</div>
        <div class="v">${ui.esc(town?.deadline || t("s2_deadline", "지체 없이"))}</div>
        <div class="d">${ui.esc(t("s2_deadline_sub", "피해를 알게 된 즉시 읍·면·동에 알려요"))}</div></div>
      ${ui.field({ id: "f-office", label: t("f_office", "신고할 곳"), value: town?.office || t("ph_office", "[○○읍사무소] 산업팀 · [000-000-0000]"), attrs: "readonly" })}
      ${town?.needs_check ? ui.needsCheck(t("needs_check", "확인 필요")) : ""}${src(town)}
      <div class="s09-rec">
        <div class="h"><b>${ui.esc(t("rec_title", "폐사 기록"))} ${ex ? ui.example() : ""}</b>${ui.badge(t("auto_link", "자동 연결"))}</div>
        <p>${ui.esc(rec ? `${rec.date} · ${rec.fish || t("fish_default", "광어")} ${ui.fmt(rec.count)}${t("unit_fish", "마리")}` : t("ex_record_line", "[날짜] · 광어 30마리 · [시각]"))}</p>
        <button type="button" class="s09-pill" id="b-rec">${ui.esc(t("view_record", "기록 보기"))}</button>
      </div>
      <span class="fx-label">${ui.esc(t("town_q", "읍·면·동에 신고했나요?"))}</span>
      ${seg("town", [{ v: "no", l: t("not_yet", "아직") }, { v: "yes", l: t("reported", "신고했어요") }], reported ? "yes" : "no")}`, "s09-card");
  }

  function step3() {
    const n = cityLeft(), city = cityStep(), suhyup = stepOf(/수협/);
    const left = form.endDate ? (n < 0 ? t("over", "기한 지남") : `${t("left", "남은 기한")} ${n}${t("days", "일")}`) : `${t("left", "남은 기한")} [0]${t("days", "일")}`;
    const reported = !!ui.getState().reports?.city;
    const payout = Number(String(form.payout).replace(/[^0-9]/g, "")) || 0;
    const common = `${ui.field({ id: "f-end", type: "date", label: t("f_end", "재난 종료일"), value: form.endDate }).replace("</span>", ` <small>${ui.esc(t("f_end_help", "지자체가 알려 주는 날짜"))}</small></span>`)}
      <button type="button" class="s09-demo" id="b-demo-end">${ui.esc(t("demo_end", "시연: 12월 15일 종료"))}</button>
      <div class="s09-box pre" style="${reported ? "opacity:.45" : ""}"><div class="k">${ui.esc(t("city_due", "시·군 신고 마감"))}</div>
        <div class="v">${ui.esc(left)}</div>
        <div class="d">${ui.esc(form.endDate && city?.deadline ? city.deadline : t("city_rule", "재난 종료일부터 10일 이내 · 날짜를 넣으면 계산해요"))}</div></div>
      ${src(city)}`;
    // 시안에는 없지만 기한 카드(D-n)를 '신고했어요'로 바꾸려면 필요해서 카드 맨 아래에 둔다
    const ask = `<span class="s09-q">${ui.esc(t("city_q", "시·군에 신고했나요?"))}</span>
      ${seg("city", [{ v: "no", l: t("not_yet", "아직") }, { v: "yes", l: t("reported", "신고했어요") }], reported ? "yes" : "no")}
      ${form.endDate ? "" : `<p class="s09-note">${ui.esc(t("end_later", "재난 종료일이 정해지면 남은 기한을 다시 알려 드려요."))}</p>`}`;
    const box = (k, v, d, cls = "") => `<div class="s09-box ${cls}"><div class="k"><span>${ui.esc(k)}</span>${ui.needsCheck(t("needs_check", "확인 필요"))}</div><div class="v">${ui.esc(v)}</div><div class="d">${ui.esc(d)}</div></div>`;
    if (!withIns) {
      return ui.card(`<h2>${ui.esc(t("s3_title", "③ 시·군 신고"))}</h2>${common}
        ${box(t("est_restore", "예상 복구비"), t("ph_amount", "[금액]"), t("est_restore_sub", "고수온 피해 · [복구 지원 기준]으로 계산한 추정값이에요"))}
        <p class="s09-note">${ui.esc(t("s3_note", "재해보험에 가입했다면 수협에 사고 접수 후 보험금을 청구하고, 보험금을 뺀 금액이 지원돼요."))}</p>${ask}`, "s09-card");
    }
    return ui.card(`<h2>${ui.esc(t("s3_title", "③ 시·군 신고"))}</h2>${common}
      ${box(t("suhyup", "수협 사고 접수 · 보험금 청구"), suhyup?.deadline || t("suhyup_due", "[기한] 이내"), t("suhyup_sub", "가입한 보험사([보험사])에 피해 사실을 알리고 청구해요").replace("[보험사]", form.insurer || t("ph_insurer_short", "[보험사]")), "pre")}${src(suhyup)}
      ${box(t("base_amount", "재해 보상 기준액"), t("ph_amount", "[금액]"), t("base_sub", "피해 규모와 [지원 기준]으로 계산한 값이에요. 보험금과 겹치는 부분은 빠질 수 있어요."))}
      <div class="s09-sup">
        <span class="k">${ui.esc(t("support_est", "지원 (추정)"))}</span>
        <div class="pills"><span class="p">${ui.esc(t("base_pill", "기준액"))} ${ui.esc(t("ph_amount", "[금액]"))}</span><span>−</span>
          <span class="p">${ui.esc(t("payout_pill", "보험금"))} ${ui.esc(payout ? `${ui.fmt(payout)}${t("won", "원")}` : t("ph_amount", "[금액]"))}</span></div>
        <div class="v">= ${ui.esc(t("ph_amount", "[금액]"))}</div>
        ${ui.field({ id: "f-payout", label: t("f_payout", "보험금 (선택)"), value: form.payout ? ui.fmt(payout) : "", placeholder: t("ph_payout", "받은 보험금 입력"), unit: t("won", "원"), attrs: 'inputmode="numeric"', help: payout ? ui.wonKorean(payout) : "" })}
        <p class="s09-note">${ui.esc(t("support_note", "보험금은 보험사에 따로 청구해요. 최종 금액은 지자체 확인 후 정해져요."))}</p>
      </div>${ask}`, "s09-card");
  }

  function step4() {
    const list = [
      ["photo", t("doc1", "피해 현장 사진"), t("doc1_sub", "폐사체와 수조가 함께 나오게")],
      ["stock", t("doc2", "입식 및 출하 증빙 서류"), t("doc2_sub", "입식량을 확인할 수 있는 서류")],
      ["record", t("doc3", "폐사 기록"), t("doc3_sub", "앱 기록으로 대신할 수 있는지 확인 필요")],
      ["etc", t("doc4", "[그 외 필요 서류]"), t("doc4_sub", "지자체 안내에 따라 달라요")],
    ];
    if (withIns) list.push(["ins", t("doc5", "보험금 청구 서류"), t("doc5_sub", "수협·보험사 양식 · 사고 접수 번호 포함")]);
    // report_guide의 서류 목록이 있으면 '그 외 필요 서류' 자리에 넣는다
    const apiDocs = [...new Set((guide || []).flatMap((s) => s.docs || []))];
    if (apiDocs.length) list[3] = ["etc", apiDocs.join(" · "), t("doc_api_sub", "신고 규칙에서 가져왔어요")];
    const d = docs(), done = list.filter(([k]) => d[k]).length;
    return ui.card(`<div style="display:flex;justify-content:space-between;align-items:center"><h2 style="font-size:19px;font-weight:800">${ui.esc(t("s4_title", "④ 신고 서류"))}</h2>
        <span class="fx-badge">${done} / ${list.length} ${ui.esc(t("ready", "준비"))}</span></div>
      <div class="s09-docs">${list.map(([k, a, b]) => `<div class="s09-doc">${ui.checkbox("doc-" + k, a, !!d[k], { sub: b })}</div>`).join("")}</div>
      <div class="s09-dis">
        <div class="h"><b>${ui.esc(t("disease_q", "질병이 의심되나요?"))}</b><span>${ui.esc(t("optional", "선택"))}</span></div>
        <p>${ui.esc(t("disease_body", "수산질병관리사에게 진단을 받아 보세요. 원인 조사와 지원에 도움이 돼요. 병명과 약은 앱이 알려 주지 않아요."))}</p>
        <button type="button" class="s09-pill" data-go="/s-33">${ui.esc(t("disease_btn", "병성감정의뢰서 초안 보기"))}</button>
      </div>`, "s09-card");
  }

  function readForm() {
    const v = (id) => el.querySelector("#" + id)?.value;
    if (v("f-date") !== undefined) form.date = v("f-date");
    if (v("f-scale") !== undefined) form.scale = v("f-scale");
    if (v("f-insurer") !== undefined) { form.insurer = v("f-insurer"); ui.setState({ insurer: form.insurer }); }
    if (v("f-end") !== undefined) form.endDate = v("f-end");
    if (v("f-payout") !== undefined) form.payout = String(v("f-payout")).replace(/[^0-9]/g, "");
    save({ endDate: form.endDate, insurance: Number(form.payout) || 0 });
  }

  function draw() {
    const last = form.step === 4;
    const body = ui.page(el, { top: ui.topBar({ title: t("top_title", "신고 안내"), back: true }), cls: "s09" });
    // 시안: 이전·다음 버튼은 화면 아래 고정이 아니라 단계 카드 바로 아래에 둔다
    const nav = `<div class="s09-nav">${ui.btn(t("prev", "이전"), { kind: "secondary", full: false, attrs: 'id="b-prev"' })}${ui.btn(last ? t("write_docs", "서류 작성하기") : t("next", "다음 단계"), { attrs: 'id="b-next"' })}</div>`;
    body.innerHTML = ddayCard() + steps() + [step1, step2, step3, step4][form.step - 1]() + nav;
    ui.bind(el);
    el.querySelector("[data-back]").onclick = () => (form.step > 1 ? go(form.step - 1) : ui.back());
    el.querySelector("#b-prev").onclick = () => (form.step > 1 ? go(form.step - 1) : ui.back());
    el.querySelector("#b-next").onclick = () => (last ? (readForm(), ui.go("/s-18")) : go(form.step + 1));
    // 미가입 | 가입 → S-09 / S-10 (입력값 유지)
    ui.onChips(el, "ins", (v) => {
      readForm();
      ui.setState({ insurance: v === "yes" ? "가입" : "미가입" });
      if ((v === "yes") !== withIns) ui.go(v === "yes" ? "/s-10" : "/s-09", { ...form, manual: true });
    });
    ui.onChips(el, "town", (v) => save({ town: v === "yes" }));
    ui.onChips(el, "city", (v) => { readForm(); save({ city: v === "yes" }); draw(); });
    el.querySelector("#b-rec")?.addEventListener("click", () => (rec ? ui.go("/s-23", { id: rec.id }) : ui.go("/s-08")));
    el.querySelector("#b-demo-end")?.addEventListener("click", async () => { form.endDate = DEMO_END; save({ endDate: DEMO_END }); await loadGuide(); draw(); });
    el.querySelector("#f-end")?.addEventListener("change", async () => { readForm(); await loadGuide(); draw(); });
    const pay = el.querySelector("#f-payout");
    pay?.addEventListener("input", () => {
      const n = Number(pay.value.replace(/[^0-9]/g, "")) || 0;
      const help = pay.closest(".fx-field").querySelector(".fx-help");
      if (help) help.textContent = n ? ui.wonKorean(n) : ""; else if (n) pay.closest(".fx-field").insertAdjacentHTML("beforeend", `<span class="fx-help">${ui.esc(ui.wonKorean(n))}</span>`);
    });
    pay?.addEventListener("change", () => { readForm(); draw(); });
    el.querySelectorAll('[id^="doc-"]').forEach((c) => c.addEventListener("change", () => {
      save({ docs: { ...docs(), [c.id.slice(4)]: c.checked } }); draw();
    }));
  }
  async function go(n) { readForm(); form.step = n; if (n >= 2) await loadGuide(); draw(); window.scrollTo(0, 0); }

  draw();
  if (form.step >= 2 || form.endDate) loadGuide().then(draw);
}

export default async function render(el, screen, ctx) {
  return renderReport(el, screen, ctx, false);
}
