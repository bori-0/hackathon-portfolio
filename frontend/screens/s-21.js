// '접수 내역' 화면 (S-21, /s-21) — 보낸 서류 목록, 접수 확인 보관, 남은 기한(D-7 임박·기한 지남), 접수 확인을 못 받은 경우 표시
// 관련 기능: F-11 · 내가 보낸 것은 state.submissions, 피그마 예시 행은 '예시'로 붙인다
// 입력: copy/s-21.json · design/screens/s-21.json
import * as ui from "../components/ui.js";

// 시안(12 · S-21) 크기: 칩 36 · 카드 패딩 16/18 · 문서 아이콘 + 제목 17/800 · 설명 13 · 상태 배지 12 (네모에 가까운 반경)
const CSS = `
.s21 .fx-body { gap: 14px; padding-top: 4px; }
.s21 .fx-chip { min-height: 36px; font-size: 14px; font-weight: 600; }
.s21 .fx-chip.on { font-weight: 800; }
.s21 .s21-card { padding: 16px 18px; border-radius: 18px; gap: 6px; }
.s21 .s21-h { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.s21 .s21-h b { display: inline-flex; align-items: center; gap: 8px; font-size: 17px; font-weight: 800; }
.s21 .s21-h .ico { color: var(--color-primary); }
.s21 .s21-sub { font-size: 13px; color: var(--color-text-muted); }
.s21 .s21-st { display: flex; gap: 8px; align-items: center; font-size: 13px; color: var(--color-text-muted); }
.s21 .fx-badge { min-height: 22px; font-size: 12px; border-radius: 6px; padding: 0 7px; }
.s21 .s21-h .fx-badge.example { border-radius: var(--radius-pill); }
`;
if (!document.getElementById("css-s-21")) document.head.insertAdjacentHTML("beforeend", `<style id="css-s-21">${CSS}</style>`);

export default async function render(el, screen, { t }) {
  const mine = (ui.getState().submissions || []).slice().reverse();
  // 남은 기한: 신고 안내(S-09)가 report_guide에서 받아 둔 값(백엔드 계산)을 먼저 쓰고, 없으면 종료일 + 10일 계산
  const rp = ui.getState().reports || {};
  const left = (end) => (!end ? null : end === rp.cityDaysFor && typeof rp.cityDaysLeft === "number" ? rp.cityDaysLeft : ui.dday(end, 10));
  const examples = [
    { doc: t("ex1_doc", "피해 신고서"), office: t("ex1_office", "서귀포시 해양수산과"), when: t("ex1_when", "8월 15일"), status: "접수 확인", dday: 6, ex: true },
    { doc: t("ex2_doc", "진단 의뢰서"), office: t("ex2_office", "제주 수산질병관리원"), when: t("ex2_when", "8월 16일"), status: "전송 완료", ex: true },
    { doc: t("ex3_doc", "피해 신고서"), office: t("ex3_office", "서귀포시 해양수산과"), when: t("ex3_when", "7월 2일"), status: "처리 완료", ex: true },
  ];
  const items = [
    ...mine.map((s) => ({ doc: s.doc, office: s.office, when: s.date, status: s.status || "전송 완료", dday: left(s.endDate), no: s.no, confirmed: s.status === "접수 확인" || s.status === "처리 완료" })),
    ...examples.map((e) => ({ ...e, confirmed: true })),
  ];
  const label = { "접수 확인": t("st_confirm", "접수 확인"), "전송 완료": t("st_sent", "전송 완료"), "처리 완료": t("st_done", "처리 완료") };
  let filter = "all";

  function draw() {
    const body = ui.page(el, { top: ui.topBar({ title: t("top_title", "접수 내역") }), tab: "me", cls: "s21" });
    const list = items.filter((i) => filter === "all" || (filter === "done" ? i.status === "처리 완료" : i.status !== "처리 완료"));
    body.innerHTML = `
      <div class="fx-chips" data-chips="f">${[["all", t("all", "전체")], ["ing", t("ing", "진행 중")], ["done", t("done", "완료")]]
        .map(([v, l]) => `<button type="button" class="fx-chip ${v === filter ? "on" : ""}" data-value="${v}" style="${v === filter ? "background:var(--color-text);border-color:var(--color-text)" : ""}">${ui.esc(l)}</button>`).join("")}</div>
      ${list.length ? list.map((i) => {
        const d = i.status === "처리 완료" || i.dday == null ? "" : i.dday < 0 ? ui.badge(t("over", "기한 지남"), "warn") : ui.badge(`D-${i.dday}`, i.dday <= 7 ? "warn" : "grey");
        const stBadge = ui.badge(label[i.status] || i.status, i.status === "접수 확인" ? "" : "grey");
        return ui.card(`<div class="s21-h"><b>${ui.icon("doc", { size: 22 })}${ui.esc(i.doc)} ${i.ex ? ui.example() : ""}</b>${d}</div>
            <span class="s21-sub">${ui.esc(i.office)} · ${ui.esc(i.when)}${i.no ? ` · ${ui.esc(i.no)}` : ""}</span>
            <span class="s21-st">${stBadge}<span>${ui.esc(i.confirmed ? t("kept", "접수 확인서 보관됨") : t("not_confirmed", "접수 확인을 아직 못 받았어요"))}</span></span>`, "s21-card");
      }).join("") : `<p class="fx-empty">${ui.esc(t("empty", "접수 내역이 없어요"))}</p>`}
      ${items.some((i) => !i.ex && i.dday != null && i.dday >= 0 && i.dday <= 7) ? `<div class="fx-box-note warn">${ui.esc(t("soon", "기한이 7일 안으로 남은 신고가 있어요. 접수가 끝났는지 확인해 주세요."))}</div>` : ""}`;
    ui.bind(el);
    el.querySelectorAll('[data-chips="f"] .fx-chip').forEach((b) => (b.onclick = () => { filter = b.dataset.value; draw(); }));
  }
  draw();
}
