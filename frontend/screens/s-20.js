// '전송 결과' 화면 (S-20, /s-20) — 전송 완료(접수 번호·보낸 서류·남은 기한) / 실패(다시 보내기 · PDF로 받아 직접 내기)
// 관련 기능: F-11 · 본선은 모의 전송. 완료되면 접수 내역(state.submissions)에 남긴다
// 입력: copy/s-20.json · design/screens/s-20.json · S-19에서 넘긴 값(params)
import * as ui from "../components/ui.js";

// 동그라미 안 느낌표 (시안: 실패 표시)
const BANG = `<svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4.5v10" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><circle cx="12" cy="19" r="1.7" fill="currentColor"/></svg>`;
// 시안(12 · S-20) 크기: 위 여백 40 · 동그라미 58 · 제목 24/800 · 카드 패딩 4/18 (항목 이름 15/700 + 설명 12) · 버튼 52 반경 16
const CSS = `
.s20 .fx-body { gap: 14px; padding-top: 32px; }
.s20 .s20-ic { width: 58px; height: 58px; border-radius: 50%; margin: 0 auto; display: flex; align-items: center; justify-content: center; color: var(--color-bg); background: var(--color-primary); }
.s20 .s20-ic.fail { background: var(--alert-adv-fg); }
.s20 .s20-head { display: flex; flex-direction: column; align-items: center; gap: 8px; margin-top: -4px; padding-bottom: 12px; text-align: center; }
.s20 .s20-head h2 { font-size: 24px; font-weight: 800; }
.s20 .s20-head p { font-size: 14px; color: var(--color-text-muted); }
.s20 .s20-card { padding: 4px 18px; border-radius: 18px; gap: 0; }
.s20 .s20-item { display: flex; align-items: center; gap: 8px; padding: 14px 0; }
.s20 .s20-item + .s20-item { border-top: 1px solid var(--color-border); }
.s20 .s20-item > div { flex: 1; display: flex; flex-direction: column; gap: 2px; }
.s20 .s20-item b { font-size: 15px; font-weight: 700; }
.s20 .s20-item small { font-size: 12px; color: var(--color-text-muted); }
.s20 .s20-item > span { font-size: 13px; font-weight: 600; }
.s20 .s20-item > span.warn { color: var(--alert-adv-fg); }
.s20 .s20-mock { font-size: 13px; padding: 12px 14px; text-align: center; }
.s20 .fx-btn.full { border-radius: 16px; }
`;
if (!document.getElementById("css-s-20")) document.head.insertAdjacentHTML("beforeend", `<style id="css-s-20">${CSS}</style>`);

export default async function render(el, screen, { t }) {
  const p = ui.params();
  const now = new Date(Date.now() + 9 * 3600e3);
  const stamp = `${ui.today().replace(/-/g, ".")} ${now.toISOString().slice(11, 16)}`;
  const docLine = `${p.doc || t("doc_default", "피해 신고서")}${p.photos ? ` · ${t("photo", "사진")} ${p.photos}${t("sheet_unit", "장")}` : ""}`;
  const office = p.office || t("office", "서귀포시 해양수산과");
  const st = ui.getState();
  // 남은 기한: 신고 안내(S-09)가 report_guide에서 받아 둔 값(백엔드 계산)을 먼저 쓰고, 없으면 종료일 + 10일 계산
  const rp = st.reports || {};
  const n = rp.endDate && rp.cityDaysFor === rp.endDate && typeof rp.cityDaysLeft === "number" ? rp.cityDaysLeft : ui.dday(rp.endDate, 10);
  const ddayTxt = n == null ? "D-?" : n < 0 ? t("over", "기한 지남") : `D-${n}`;

  // 완료: 접수 번호를 만들고 한 번만 저장한다 (새로고침해도 두 번 쌓이지 않게 params에 표시)
  let no = p.no;
  if (p.ok && !no) {
    const day = ui.today().replace(/-/g, "");
    const seq = (st.submissions || []).filter((s) => String(s.no || "").includes(day.slice(4))).length + 1;
    no = `JJ-${day.slice(0, 4)}-${day.slice(4)}-${String(seq).padStart(3, "0")}`;
    ui.setState((s) => ({ submissions: [...(s.submissions || []), { no, doc: p.doc || t("doc_default", "피해 신고서"), office, date: ui.today(), status: "접수 확인", endDate: s.reports?.endDate || "", mock: true }] }));
    sessionStorage.setItem("gh.params", JSON.stringify({ ...p, no }));
  }

  const body = ui.page(el, { top: ui.topBar({ title: t("top_title", "전송 결과") }), tab: "home", cls: "s20" });
  const circle = (ok) => `<div class="s20-ic ${ok ? "" : "fail"}">${ok ? ui.icon("check", { size: 30 }) : BANG}</div>`;
  const item = (k, sub, v = "", cls = "") => `<div class="s20-item"><div><b>${ui.esc(k)}</b>${sub ? `<small>${ui.esc(sub)}</small>` : ""}</div>${v ? `<span class="${cls}">${ui.esc(v)}</span>` : ""}</div>`;
  if (p.ok) {
    body.innerHTML = `${circle(true)}
      <div class="s20-head"><h2>${ui.esc(t("ok_title", "전송했어요"))}</h2>
      <p>${ui.esc(office)} · ${ui.esc(stamp)}</p></div>
      ${ui.card(`${item(t("no_label", "접수 번호"), t("mock", "모의 전송"), no, "num")}
        ${item(t("sent_docs", "보낸 서류"), docLine)}
        ${item(t("left", "남은 기한"), t("left_rule", "재난종료일부터 10일"), ddayTxt, "warn")}`, "s20-card")}
      <div class="fx-box-note caution s20-mock">${ui.esc(t("mock_note", "본선에서는 모의 전송이에요. 실제 기관으로는 보내지 않아요."))}</div>
      ${ui.btn(t("history", "접수 내역 보기"), { attrs: 'data-go="/s-21"' })}
      ${ui.btn(t("home", "홈으로"), { kind: "outline", attrs: 'data-go="/"' })}`;
  } else {
    body.innerHTML = `${circle(false)}
      <div class="s20-head"><h2>${ui.esc(t("fail_title", "보내지 못했어요"))}</h2>
      <p>${ui.esc(t("fail_body", "인터넷 연결이 끊겼어요. 작성한 내용은 저장돼 있어요."))}</p></div>
      ${ui.card(`${item(t("to", "받는 기관"), office)}
        ${item(t("to_send", "보낼 서류"), docLine)}`, "s20-card")}
      ${ui.btn(t("retry", "다시 보내기"), { attrs: 'id="b-retry"' })}
      ${ui.btn(t("pdf", "PDF로 받아 직접 내기"), { kind: "outline", ic: "download", attrs: 'id="b-pdf"' })}`;
  }
  ui.bind(el);
  el.querySelector("#b-retry")?.addEventListener("click", () => {
    if (navigator.onLine === false) return ui.snackbar(t("still_off", "아직 인터넷에 연결되지 않았어요"));
    ui.go("/s-20", { ...p, ok: true });
  });
  el.querySelector("#b-pdf")?.addEventListener("click", () => window.print());
}
