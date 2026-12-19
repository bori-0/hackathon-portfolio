// '서류 미리보기·최종 점검' 화면 (S-19, /s-19) — 채운 서류 보기, 빈 필수 칸 안내, AI가 채운 칸 '확인필요', 제출 확인 창 → 전송 결과
// 관련 기능: F-11 · 본선은 모의 전송 (실제 기관으로 보내지 않음)
// 입력: copy/s-19.json · design/screens/s-19.json · S-18에서 넘긴 값(params)
import * as ui from "../components/ui.js";

// 동그라미 느낌표 (시안: 노란 빈 칸 안내 머리)
const WARN = `<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="currentColor"/><path d="M12 7v6M12 16.5v.5" stroke="var(--caution-bg)" stroke-width="2.4" stroke-linecap="round"/></svg>`;
// 시안(12 · S-19) 크기: 서류 카드 패딩 20 · 제목 17/800 · 줄 이름 13(폭 78) + 값 14/600 왼쪽 정렬 · 확인필요 배지는 오른쪽 · 버튼 52 반경 16
const CSS = `
.s19 .fx-body { gap: 14px; padding-top: 4px; }
.s19 .s19-card { padding: 20px; border-radius: 18px; gap: 10px; }
.s19 .s19-title { font-size: 17px; font-weight: 800; }
.s19 .s19-rows { display: flex; flex-direction: column; gap: 10px; }
.s19 .s19-kv { display: flex; align-items: center; gap: 8px; min-height: 22px; }
.s19 .s19-kv > span:first-child { flex: 0 0 78px; font-size: 13px; color: var(--color-text-muted); }
.s19 .s19-kv > span:nth-child(2) { flex: 1; font-size: 14px; font-weight: 600; }
.s19 .s19-kv .fx-badge { min-height: 20px; font-size: 11px; padding: 0 6px; border-radius: 4px; }
.s19 .s19-empty { color: var(--caution-fg); font-weight: 600; }
.s19 .s19-miss { display: flex; align-items: center; gap: 8px; padding: 14px 18px; border-radius: 18px; font-size: 15px; }
.s19 .s19-miss .fx-link { color: var(--color-primary); font-size: 14px; min-height: 32px; }
.s19 .s19-ai { font-size: 13px; padding: 12px 14px; }
.s19 .fx-btn.full { border-radius: 16px; }
`;
if (!document.getElementById("css-s-19")) document.head.insertAdjacentHTML("beforeend", `<style id="css-s-19">${CSS}</style>`);

export default async function render(el, screen, { t }) {
  const p = ui.params();
  const f = p.fields || {};
  const filled = p.filled || [];
  const st = ui.getState();
  const farm = ui.currentFarm();
  const office = t("office", "서귀포시 해양수산과");
  const who = `${st.user?.name || t("ph_name", "김○○")} (${farm?.name || ""})`;
  const flag = (k) => (filled.includes(k) ? `<span class="fx-badge example">${ui.esc(t("needs_check", "확인필요"))}</span>` : "");
  const val = (k, v) => (String(v || "").trim() ? ui.esc(v) : `<span class="s19-empty">${ui.esc(t("empty", "(비어 있음)"))}</span>`);
  const missing = [["amount", t("f_amount", "피해 금액")]].filter(([k]) => !String(f[k] || "").trim());
  const photos = (st.records || []).filter((r) => r.kind === "폐사").slice(-1)[0]?.photos?.length || 0;

  const body = ui.page(el, { top: ui.topBar({ title: t("top_title", "미리보기") }), tab: "home", cls: "s19" });
  const kv = (k, v, f = "") => `<div class="s19-kv"><span>${ui.esc(k)}</span><span>${v}</span>${f}</div>`;
  body.innerHTML = `
    ${ui.card(`<h2 class="s19-title">${ui.esc(t("doc_title", "어업 재해 피해 신고서"))}</h2><div class="s19-rows">
      ${kv(t("f_who", "신고인"), ui.esc(who))}
      ${kv(t("f_date", "피해 일자"), val("date", f.date), flag("date"))}
      ${kv(t("f_tank", "피해 수조"), val("tank", f.tank), flag("tank"))}
      ${kv(t("f_count", "폐사 수량"), val("count", f.count), flag("count"))}
      ${kv(t("f_cause", "원인"), val("cause", f.cause))}
      ${kv(t("f_amount", "피해 금액"), val("amount", f.amount))}</div>`, "s19-card")}
    ${missing.length ? `<div class="fx-box-note caution s19-miss">${WARN}
      <b style="flex:1">${ui.esc(t("missing", "빈 필수 칸"))} ${missing.length}${ui.esc(t("count_unit", "개"))} · ${ui.esc(missing.map((m) => m[1]).join(", "))}</b>
      <button class="fx-link" id="b-fix-missing">${ui.esc(t("goto", "바로 가기"))}</button></div>` : ""}
    ${filled.length ? `<div class="fx-box-note pre s19-ai">${ui.esc(t("ai_note", "AI가 채운 칸 {n}개에 “확인필요”가 붙어 있어요. 맞는지 확인해 주세요.").replace("{n}", filled.length))}</div>` : ""}
    ${ui.btn(t("submit", "제출"), { attrs: 'id="b-submit"' })}
    ${ui.btn(t("edit", "고치기"), { kind: "outline", attrs: 'id="b-edit"' })}`;
  ui.bind(el);

  const toEdit = (tried) => ui.go("/s-18", { fields: f, filled, kind: p.kind, tried });
  el.querySelector("#b-edit").onclick = () => toEdit(false);
  el.querySelector("#b-fix-missing")?.addEventListener("click", () => toEdit(true));
  el.querySelector("#b-submit").onclick = async () => {
    if (ui.isGuest()) return ui.guestGate(t);
    if (missing.length) return ui.snackbar(t("fill_first", "빈 필수 칸을 먼저 채워 주세요"), { action: t("goto", "바로 가기"), onAction: () => toEdit(true) });
    const attach = [t("doc_title", "어업 재해 피해 신고서"), photos ? `${t("photo", "사진")} ${photos}${t("sheet_unit", "장")}` : ""].filter(Boolean).join(" · ");
    const ok = await ui.confirmBox({
      title: t("confirm_title", "이대로 제출할까요?"),
      body: "",
      extra: `<div>
        <div class="fx-kv"><span>${ui.esc(t("c_to", "받는 기관"))}</span><span>${ui.esc(office)}</span></div>
        <div class="fx-kv"><span>${ui.esc(t("c_attach", "첨부"))}</span><span>${ui.esc(attach)}</span></div>
        <div class="fx-kv"><span>${ui.esc(t("c_private", "보내는 개인정보"))}</span><span>${ui.esc(t("c_private_v", "이름 · 휴대폰 번호 · 양식장 주소"))}</span></div></div>
        <p class="fx-note">${ui.esc(t("mock_note", "본선에서는 모의 전송이에요. 실제 기관으로는 보내지 않아요."))}</p>`,
      ok: t("c_ok", "제출"), cancel: t("c_cancel", "취소"),
    });
    if (!ok) return;
    ui.go("/s-20", { ok: navigator.onLine !== false, office, doc: t("doc_title_short", "피해 신고서"), photos, fields: f, filled, kind: p.kind });
  };
}
