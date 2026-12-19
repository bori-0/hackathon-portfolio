// '자주 묻는 질문' 화면 (S-17, /s-17) — 특보 기준 / 오늘 할 일 / 신고·지원 / 보험으로 묶어 한두 문장 요약과 출처·확인 상태
// 관련 기능: F-10 · 이 화면은 이 파일만 고친다 · 시안: 피그마 15 S-17 (시안에는 '오늘 할 일' 내용만 있음 — 나머지는 CLAUDE.md에 있는 사실만, 확인 필요 표시)
// 입력: copy/s-17.json · components/ui.js · design/screens/s-17.json
import * as ui from "../components/ui.js";

export default async function render(el, screen, { t }) {
  const p = ui.params();
  let cat = p.cat || "todo";
  let open = 0;
  const CATS = [
    { value: "alert", label: t("cat_alert", "특보 기준") },
    { value: "todo", label: t("cat_todo", "오늘 할 일") },
    { value: "report", label: t("cat_report", "신고·지원") },
    { value: "insurance", label: t("cat_insurance", "보험") },
  ];
  // 질문: q, 답: a, 근거: src, 확인 필요: check
  const FAQ = {
    alert: [
      { q: t("alert_q1", "특보 단계는 어떻게 나뉘나요?"), a: t("alert_a1", "예비특보는 25℃, 주의보는 28℃, 경보는 28℃가 3일 이상 이어질 때예요. 앱은 해역 수온으로 단계를 계산해 보여 줘요."), src: t("alert_src1", "팀 기준표"), check: true },
      { q: t("alert_q2", "특보 단계는 누가 판단하나요?"), a: t("alert_a2", "앱의 코드가 수온 값으로 계산해요. AI가 단계를 정하지 않아요."), src: t("alert_src2", "장담 계산 방식") },
    ],
    todo: [
      { q: t("todo_q1", "사료는 왜 줄여야 하나요?"), a: t("todo_a1", "수온이 높으면 광어가 산소를 더 많이 써요. 사료를 평소의 절반 이하로 줄이면 소화에 드는 산소가 줄어 폐사 위험이 낮아져요."), src: t("todo_src1", "국립수산과학원 고수온 대응 요령") },
      { q: t("todo_q2", "산소 공급 장치는 언제 켜나요?"), a: t("todo_a2", "[관리요령 항목 확인 필요]"), src: t("todo_src2", "해양수산부 고수온 관리요령"), check: true },
      { q: t("todo_q3", "할 일을 다 못 하면 어떻게 되나요?"), a: t("todo_a3", "체크하지 못한 할 일은 그날 기록에 '미완료'로 남아요. 다음 날 다시 확인할 수 있어요."), src: t("todo_src3", "장담 기록 방식") },
      { q: t("todo_q4", "체크를 잘못 눌렀어요"), a: t("todo_a4", "같은 항목을 한 번 더 누르면 체크가 풀려요."), src: t("todo_src4", "장담 사용법") },
    ],
    report: [
      { q: t("report_q1", "폐사가 나면 어디에 언제 신고하나요?"), a: t("report_a1", "읍·면·동에는 지체 없이 알리고, 시·군에는 재난 종료일부터 10일 안에 신고해요."), src: t("report_src1", "신고 안내 기준"), check: true },
      { q: t("report_q2", "지원금은 얼마나 받나요?"), a: t("report_a2", "앱은 지원금 액수를 알려 주지 않아요. 최종 금액은 지자체 확인 후 정해져요."), src: t("report_src2", "장담 안내 원칙") },
    ],
    insurance: [
      { q: t("ins_q1", "보험금은 얼마나 나오나요?"), a: t("ins_a1", "앱은 보험금 액수를 알려 주지 않아요. 가입한 보험사에 피해 사실을 알리고 청구해요."), src: t("ins_src1", "장담 안내 원칙") },
      { q: t("ins_q2", "특약 가입 여부를 모르면요?"), a: t("ins_a2", "'모르겠어요'로 두면 특약 없음으로 계산해요. 내 정보 › 해역 · 특약 설정에서 언제든 바꿀 수 있어요."), src: t("ins_src2", "장담 계산 방식") },
    ],
  };
  const body = ui.page(el, { top: ui.topBar({ title: t("title", "자주 묻는 질문") }), tab: "me" });

  const draw = () => {
    const list = FAQ[cat];
    const item = (f, i) => {
      const on = i === open;
      return `<div style="${i ? "border-top:1px solid var(--color-border);" : ""}">
        <button class="fx-row" data-i="${i}" aria-expanded="${on}" style="min-height:${on ? 56 : 48}px;padding:${on ? "14px" : "4px"} 18px 4px"><span class="fx-row-text"><b>${ui.esc(f.q)}</b></span>${ui.icon(on ? "chevU" : "chevD", { size: 18, cls: "chev" })}</button>
        ${on ? `<div style="padding:0 18px 16px;display:flex;flex-direction:column;gap:8px">
          <p style="font-size:15px;line-height:1.6;color:var(--color-text-muted)">${ui.esc(f.a)}</p>
          <p class="small" style="color:var(--color-primary);font-weight:700;display:flex;gap:6px;align-items:center;flex-wrap:wrap">${ui.esc(t("source_prefix", "근거 · "))}${ui.esc(f.src)}${f.check ? ui.needsCheck(t("needs_check", "확인 필요")) : ""}</p></div>` : ""}
      </div>`;
    };
    const first = list[open] ? `<div class="fx-card flat" style="border-color:var(--color-primary)">${item(list[open], open)}</div>` : "";
    const rest = list.map((f, i) => (i === open ? "" : item(f, i))).filter(Boolean);
    body.innerHTML = `
      <div class="fx-chips" style="flex-wrap:nowrap;overflow-x:auto">${CATS.map((c) => `<button class="fx-chip ${c.value === cat ? "on" : ""}" data-cat="${c.value}" aria-pressed="${c.value === cat}" style="${c.value === cat ? "background:var(--color-text);border-color:var(--color-text)" : ""}">${ui.esc(c.label)}</button>`).join("")}</div>
      ${first}
      ${rest.length ? `<div class="fx-card flat">${rest.join("").replace(/^<div style="border-top:[^"]*">/, '<div style="">')}</div>` : ""}
      <p class="fx-box-note pre">${ui.esc(t("back_note", "뒤로 가면 오늘 할 일의 보던 자리로 돌아가요"))}</p>`;
    body.style.cssText += "gap:14px;padding-top:4px"; // 시안: 본문 gap14 · 위 여백 4
    body.querySelectorAll("[data-cat]").forEach((b) => (b.onclick = () => { cat = b.dataset.cat; open = 0; draw(); }));
    body.querySelectorAll("[data-i]").forEach((b) => (b.onclick = () => { const i = +b.dataset.i; open = open === i ? -1 : i; draw(); }));
  };
  draw();
}
