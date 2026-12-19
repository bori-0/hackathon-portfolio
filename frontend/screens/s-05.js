// '다시 말해 주세요' 화면 (S-05, /s-05) — 알아들은 말을 보여 주고 다시 말하거나 직접 입력한다
// 관련 기능: F-04 · 시안: 09 말로 기록하기 · S-05 다시 말해 주세요
// 입력: copy/s-05.json · components/ui.js · design/screens/s-05.json
import * as ui from "../components/ui.js";

// 시안(09 · S-05) 크기: 마이크 원 104(흰 바탕 + 그림자) · 제목 22/800 · 아래쪽 직접 입력 카드
const CSS = `
.s05 .fx-body { gap: 12px; }
.s05-top { display: flex; flex-direction: column; align-items: center; text-align: center; margin-top: 126px; }
.s05-top .h { font-size: 11px; color: var(--color-text-muted); }
.s05-top q { font-size: 13px; color: var(--color-text-muted); margin-top: 6px; }
.s05-mic { width: 104px; height: 104px; border-radius: 50%; border: 1px solid var(--color-border); background: var(--color-bg); box-shadow: 0 6px 16px rgba(18, 56, 78, .12); display: flex; align-items: center; justify-content: center; color: var(--color-text); cursor: pointer; margin: 22px 0 16px; padding: 0; }
.s05-top h1 { font-size: 22px; font-weight: 800; }
.s05-top p { font-size: 13px; color: var(--color-text-muted); line-height: 1.6; margin-top: 6px; }
.s05-or { display: flex; align-items: center; gap: 12px; color: var(--color-text-muted); font-size: 12px; margin: auto -16px 0; }
.s05-or span { flex: 1; height: 1px; background: var(--color-border); }
.s05-card { padding: 20px 20px; gap: 12px; border-radius: 22px; }
.s05-card h2 { font-size: 14px; font-weight: 800; }
.s05-card input { width: 100%; height: 48px; padding: 0 14px; font: inherit; font-size: 15px; color: var(--color-text); border: 1px solid var(--color-border); border-radius: var(--radius-tile); background: var(--color-bg); box-sizing: border-box; }
.s05-card input:focus { outline: none; border-color: var(--color-primary); }
.s05-card .fx-btn { border-radius: var(--radius-pill); }
`;
if (!document.getElementById("css-s-05")) document.head.insertAdjacentHTML("beforeend", `<style id="css-s-05">${CSS}</style>`);

export default async function render(el, screen, { APIS, call, t }) {
  const raw = ui.params().raw || "";
  const body = ui.page(el, { top: ui.topBar({ title: t("title", "말하기") }), cls: "s05" });
  body.innerHTML = `
    <section class="s05-top">
      ${raw ? `<span class="h">${ui.esc(t("heard", "이렇게 들었어요"))}</span><q>${ui.esc(raw)}</q>` : ""}
      <button class="s05-mic" data-go="/s-04" aria-label="${ui.esc(t("mic_label", "다시 말하기"))}">${ui.icon("mic", { size: 34 })}</button>
      <h1>${ui.esc(t("again_title", "다시 말해 주세요"))}</h1>
      <p>${ui.esc(t("again_hint1", "마이크를 누르고 '사료 줄였어'처럼"))}<br>${ui.esc(t("again_hint2", "짧게 말하면 잘 알아들어요"))}</p>
    </section>
    <div class="s05-or"><span></span>${ui.esc(t("or", "또는"))}<span></span></div>
    ${ui.card(`<h2>${ui.esc(t("manual_title", "직접 입력하기"))}</h2>
      <form id="f" style="display:flex;flex-direction:column;gap:10px">
        <input id="m" name="m" placeholder="${ui.esc(t("manual_ph", "예: 사료 줄였어"))}" aria-label="${ui.esc(t("manual_title", "직접 입력하기"))}">
        ${ui.btn(t("manual_submit", "입력"))}
      </form>`, "s05-card")}`;
  ui.bind(el);
  body.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    const text = body.querySelector("#m").value.trim();
    if (!text) return ui.go("/s-06", { manual: true });
    let draft = null;
    try { const { data } = await call(APIS.record_draft, { body: { text } }); draft = typeof data?.draft === "object" ? data.draft : null; } catch {}
    // 정리하지 못했거나 서버가 꺼져 있으면 직접 입력 칸으로 (마릿수 등은 비워 두고 '확인 필요')
    ui.go("/s-06", draft ? { draft, raw: text } : { manual: true, raw: text });
  };
}
