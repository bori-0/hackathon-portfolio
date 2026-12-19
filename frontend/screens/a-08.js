// '비밀번호 찾기' 화면 (A-08, /a-08) — 아이디와 휴대폰 문자 인증 뒤 새 비밀번호를 정한다
// 관련 기능: F-06 (docs/spec/features.md) · 이 화면은 이 파일만 고친다
// 입력: copy/a-08.json · components/ui.js · design/screens/a-08.json · 시연 인증번호 123456
import * as ui from "../components/ui.js";

const DEMO_CODE = "123456";

// 시안(A-08): 번호 카드 2개(pad 20, 간격 16, 번호 원은 둘 다 틸) · 옆 버튼 반경 14 · 알약 CTA 56
const CSS = `<style>
.fx-a08 .fx-btn { border-radius: var(--radius-pill); min-height: 56px; }
.fx-a08 .fx-label { font-size: 14px; }
.fx-a08 .fx-help { font-size: 13px; }
.fx-a08 .fx-input-wrap input { border-radius: 14px; min-height: 56px; font-size: 16px; }
.fx-a08 .fx-input-wrap input[disabled] { background: var(--color-bg); }
.fx-a08 .side { min-height: 56px; border-radius: 14px; font-size: 14px; padding: 0 14px; border-color: var(--color-border); }
.fx-a08 .side[disabled] { background: var(--color-bg); color: var(--color-text-muted); border-color: var(--color-border); }
.fx-a08 .fx-body { padding-top: 6px; gap: 14px; }
.fx-a08 .num-card { padding: 20px; gap: 16px; }
.fx-a08 .num-card .fx-h3 { font-size: 16px; }
.fx-a08 .small-note { font-size: 12px; padding: 0 4px; }
</style>`;

export default async function render(el, screen, { t }) {
  const e = ui.esc;
  const v = { id: "", phone: "", code: "", pw: "", pw2: "" };
  let sent = false, verified = false, stop = null;
  const sideBtn = (act, label, dis = false) => `<button type="button" class="fx-btn secondary side" data-act="${act}" ${dis ? "disabled" : ""}>${e(label)}</button>`;
  const head = (n, title, on) => `<div style="display:flex;align-items:center;gap:10px"><span class="fx-num-circle on">${n}</span><b class="fx-h3">${e(title)}</b></div>`;

  function draw(err = {}) {
    stop?.();
    const body = ui.page(el, { top: ui.topBar({ title: t("title", "비밀번호 찾기") }), cls: "fx-a08", bottom: ui.btn(t("submit", "바꾸고 로그인하기"), { attrs: 'data-act="submit"' }) });
    body.innerHTML = `${CSS}
      ${ui.card(`${head(1, t("step1", "본인 확인"), !verified)}
        ${ui.field({ id: "f-id", label: t("id_label", "아이디"), value: v.id, placeholder: t("id_ph", "아이디"), error: err.id, attrs: 'autocomplete="username" autocapitalize="none"' })}
        ${ui.field({ id: "f-phone", type: "tel", label: t("phone_label", "휴대폰 번호"), value: v.phone, placeholder: t("phone_ph", "010-0000-0000"), error: err.phone, attrs: 'inputmode="numeric" autocomplete="tel"', action: sideBtn("send", t("send", "인증번호 받기"), verified) })}
        ${ui.field({ id: "f-code", label: t("code_label", "인증번호"), value: v.code, placeholder: t("code_ph", "6자리"), error: err.code, help: verified ? t("verified", "인증했어요") : "", attrs: `inputmode="numeric" maxlength="6" autocomplete="one-time-code" ${sent && !verified ? "" : "disabled"}`, action: sideBtn("verify", t("verify", "확인"), !sent || verified) })}
        ${sent && !verified ? `<p class="fx-note" style="font-size:13px;margin-top:-8px">${e(t("left", "남은 시간"))} <span class="num" data-timer>03:00</span></p>` : ""}`, "num-card")}
      ${ui.card(`${head(2, t("step2", "새 비밀번호"), verified)}
        ${ui.field({ id: "f-pw", type: "password", label: t("pw_label", "새 비밀번호"), value: v.pw, placeholder: t("pw_ph", "8자 이상"), help: t("pw_help", "영문과 숫자를 섞어 8자 이상"), error: err.pw, attrs: `autocomplete="new-password" ${verified ? "" : "disabled"}` })}
        ${ui.field({ id: "f-pw2", type: "password", label: t("pw2_label", "새 비밀번호 확인"), value: v.pw2, placeholder: t("pw2_ph", "한 번 더 입력"), error: err.pw2, attrs: `autocomplete="new-password" ${verified ? "" : "disabled"}` })}`, "num-card")}`;
    const read = () => { for (const k of ["id", "phone", "code", "pw", "pw2"]) v[k] = body.querySelector(`#f-${k}`).value.trim(); };
    if (sent && !verified) stop = ui.countdown(body.querySelector("[data-timer]"), 180, () => { sent = false; draw({ code: t("expired", "인증 시간이 지났어요. 다시 받아 주세요") }); });
    body.querySelector('[data-act="send"]').onclick = () => {
      read();
      const er = {};
      if (!v.id) er.id = t("id_err", "아이디를 넣어 주세요");
      if (!/^01\d-?\d{3,4}-?\d{4}$/.test(v.phone)) er.phone = t("phone_err", "휴대폰 번호를 확인해 주세요");
      if (Object.keys(er).length) return draw(er);
      sent = true; draw(); ui.snackbar(t("sent", "인증번호를 보냈어요"));
    };
    body.querySelector('[data-act="verify"]').onclick = () => {
      read();
      if (v.code !== DEMO_CODE) return draw({ code: t("code_wrong", "인증번호가 맞지 않아요") });
      verified = true; draw();
    };
    el.querySelector('[data-act="submit"]').onclick = () => {
      read();
      if (!verified) return draw({ code: t("need_verify", "먼저 휴대폰 번호를 인증해 주세요") });
      const er = {};
      if (!(v.pw.length >= 8 && /[a-zA-Z]/.test(v.pw) && /\d/.test(v.pw))) er.pw = t("pw_err", "영문과 숫자를 섞어 8자 이상으로 넣어 주세요");
      if (v.pw2 !== v.pw) er.pw2 = t("pw2_err", "비밀번호가 같지 않아요");
      if (Object.keys(er).length) return draw(er);
      sessionStorage.removeItem("gh.loginFails");
      ui.snackbar(t("done", "비밀번호를 바꿨어요. 새 비밀번호로 로그인해 주세요"));
      ui.go("/a-06");
    };
  }
  window.addEventListener("hashchange", () => stop?.(), { once: true });
  draw();
}
