// '아이디 찾기' 화면 (A-07, /a-07) — 휴대폰 문자 인증 뒤 아이디 일부를 가려서 보여 준다
// 관련 기능: F-06 (docs/spec/features.md) · 이 화면은 이 파일만 고친다
// 입력: copy/a-07.json · components/ui.js · design/screens/a-07.json · 시연 인증번호 123456
import * as ui from "../components/ui.js";

const DEMO_CODE = "123456";

// 시안(171:649): 번호 카드 2개(pad 20, 간격 16, 번호 원은 둘 다 틸) · 옆 버튼 반경 14 · 알약 CTA 56
const CSS = `<style>
.fx-a07 .fx-btn { border-radius: var(--radius-pill); min-height: 56px; }
.fx-a07 .fx-label { font-size: 14px; }
.fx-a07 .fx-help { font-size: 13px; }
.fx-a07 .fx-input-wrap input { border-radius: 14px; min-height: 56px; font-size: 16px; }
.fx-a07 .fx-input-wrap input[disabled] { background: var(--color-bg); }
.fx-a07 .side { min-height: 56px; border-radius: 14px; font-size: 14px; padding: 0 14px; border-color: var(--color-border); }
.fx-a07 .side[disabled] { background: var(--color-bg); color: var(--color-text-muted); border-color: var(--color-border); }
.fx-a07 .fx-body { padding-top: 6px; gap: 14px; }
.fx-a07 .num-card { padding: 20px; gap: 16px; }
.fx-a07 .num-card .fx-h3 { font-size: 16px; }
.fx-a07 .small-note { font-size: 12px; padding: 0 4px; }
</style>`;

export default async function render(el, screen, { t }) {
  const e = ui.esc;
  let sent = false, found = "", stop = null, phone = "", error = "";
  const mask = (id) => (id.length <= 3 ? id[0] + "**" : id.slice(0, 3) + "*".repeat(Math.max(3, id.length - 3)));
  const sideBtn = (act, label, dis = false) => `<button type="button" class="fx-btn secondary side" data-act="${act}" ${dis ? "disabled" : ""}>${e(label)}</button>`;
  const head = (n, title, on) => `<div style="display:flex;align-items:center;gap:10px"><span class="fx-num-circle on">${n}</span><b class="fx-h3">${e(title)}</b></div>`;

  function draw() {
    stop?.();
    const body = ui.page(el, { top: ui.topBar({ title: t("title", "아이디 찾기") }), cls: "fx-a07", bottom: ui.btn(t("go_login", "로그인하러 가기"), { attrs: 'data-go="/a-06"' }) });
    body.innerHTML = `${CSS}
      ${ui.card(`${head(1, t("step1", "휴대폰 번호 확인"), !found)}
        ${ui.field({ id: "f-phone", type: "tel", label: t("phone_label", "가입한 휴대폰 번호"), value: phone, placeholder: t("phone_ph", "010-0000-0000"), attrs: 'inputmode="numeric" autocomplete="tel"', action: sideBtn("send", t("send", "인증번호 받기"), !!found) })}
        ${ui.field({ id: "f-code", label: t("code_label", "인증번호"), placeholder: t("code_ph", "6자리"), error, attrs: `inputmode="numeric" maxlength="6" autocomplete="one-time-code" ${sent && !found ? "" : "disabled"}`, action: sideBtn("verify", t("verify", "확인"), !sent || !!found) })}
        ${sent && !found ? `<p class="fx-note" style="font-size:13px;margin-top:-8px">${e(t("left", "남은 시간"))} <span class="num" data-timer>03:00</span></p>` : ""}`, "num-card")}
      ${ui.card(`${head(2, t("step2", "찾은 아이디"), !!found)}
        <div class="fx-box-note center" style="padding:20px;border-radius:16px">
          <div class="fx-note">${e(t("found_label", "가입한 아이디"))}</div>
          <div class="fx-big" style="margin-top:2px;font-size:28px;letter-spacing:1px">${found ? e(found) : "—"}</div></div>`, "num-card")}
      <p class="fx-note small-note">${e(t("social_note", "연동 로그인(카카오 · 구글 · 네이버)으로 가입했다면 아이디가 없어요."))}</p>`;
    ui.bind(el);
    if (sent && !found) stop = ui.countdown(body.querySelector("[data-timer]"), 180, () => { sent = false; error = t("expired", "인증 시간이 지났어요. 다시 받아 주세요"); draw(); });
    body.querySelector('[data-act="send"]').onclick = () => {
      phone = body.querySelector("#f-phone").value.trim();
      if (!/^01\d-?\d{3,4}-?\d{4}$/.test(phone)) { error = ""; ui.snackbar(t("phone_err", "휴대폰 번호를 확인해 주세요")); return; }
      sent = true; error = ""; draw(); ui.snackbar(t("sent", "인증번호를 보냈어요"));
    };
    body.querySelector('[data-act="verify"]').onclick = () => {
      if (body.querySelector("#f-code").value.trim() !== DEMO_CODE) { error = t("code_wrong", "인증번호가 맞지 않아요"); return draw(); }
      const s = ui.getState();
      found = mask(s.user && !s.user.guest && s.user.id && s.user.via === "id" ? s.user.id : "abcfarm");
      error = ""; draw();
    };
  }
  window.addEventListener("hashchange", () => stop?.(), { once: true });
  draw();
}
