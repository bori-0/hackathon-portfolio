// '휴대폰 번호 변경' 화면 (S-13, /s-13) — 새 번호로 문자 인증을 다시 한다
// 관련 기능: F-08 · 이 화면은 이 파일만 고친다 · 시안: 피그마 15 S-13 새 번호 문자 인증
// 입력: copy/s-13.json · components/ui.js · design/screens/s-13.json  (시연 인증번호 123456 · 이미 등록된 번호 예시 010-0000-0000)
import * as ui from "../components/ui.js";

const DEMO_CODE = "123456";
const DUP_DEMO = "010-0000-0000";

export default async function render(el, screen, { t }) {
  const body = ui.page(el, {
    top: ui.topBar({ title: t("title", "휴대폰 번호 변경") }),
    tab: "me",
  });
  body.innerHTML = `
    <h2 class="fx-h2">${ui.esc(t("heading", "새 휴대폰 번호로 인증해 주세요"))}</h2>
    <p class="fx-sub">${ui.esc(t("sub", "인증에 성공해야 번호가 바뀌어요"))}</p>
    ${ui.field({ id: "phone", label: t("new_number", "새 번호"), type: "tel", placeholder: t("phone_ph", "010-0000-0000"), attrs: 'inputmode="numeric" autocomplete="tel"',
      action: `<button type="button" class="fx-btn tint sm" id="send" style="color:var(--color-text)">${ui.esc(t("send", "인증번호 받기"))}</button>` })}
    ${ui.field({ id: "code", label: t("code", "인증번호"), placeholder: t("code_ph", "6자리"), attrs: 'inputmode="numeric" maxlength="6" autocomplete="one-time-code"',
      action: `<b id="timer" class="num" style="position:absolute;right:16px;color:var(--alert-adv-fg)"></b>` })}
    <p class="fx-help" id="hint">${ui.esc(t("hint", "30초 뒤 다시 받을 수 있어요 · 하루 5회까지"))}</p>
    <p class="fx-box-note warn" id="err" hidden></p>
    ${ui.btn(t("confirm", "확인"), { attrs: 'id="ok"' })}`;
  body.style.cssText += "gap:14px;padding-top:4px"; // 시안: 본문 gap14 · 위 여백 4
  ui.bind(el);

  const $ = (s) => el.querySelector(s);
  let stop = null, sentAt = 0, sends = 0;
  const showErr = (m) => { $("#err").textContent = m; $("#err").hidden = !m; };
  $("#send").onclick = () => {
    const p = $("#phone").value.trim();
    showErr("");
    if (!/^01\d-?\d{3,4}-?\d{4}$/.test(p)) return showErr(t("err_format", "휴대폰 번호를 다시 확인해 주세요"));
    if (p.replace(/-/g, "") === DUP_DEMO.replace(/-/g, "")) return showErr(t("err_dup", "이미 다른 계정에 등록된 번호예요 (오류 예시)"));
    if (sentAt && Date.now() - sentAt < 30e3) return ui.snackbar(t("wait_resend", "30초 뒤 다시 받을 수 있어요"));
    if (sends >= 5) return showErr(t("err_limit", "오늘은 더 받을 수 없어요 · 하루 5회까지"));
    sends++; sentAt = Date.now();
    $("#send").querySelector("span").textContent = t("resend", "다시 받기");
    stop?.(); stop = ui.countdown($("#timer"), 180, () => showErr(t("err_expired", "인증 시간이 지났어요. 다시 받아 주세요")));
    ui.snackbar(t("sent", "인증번호를 보냈어요 · 시연 번호 123456"));
    $("#code").focus();
  };
  $("#ok").onclick = () => {
    showErr("");
    if (!sentAt) return showErr(t("err_need_send", "먼저 인증번호를 받아 주세요"));
    if ($("#code").value.trim() !== DEMO_CODE) return showErr(t("err_code", "인증번호가 맞지 않아요"));
    stop?.();
    const s = ui.getState();
    ui.setState({ user: { ...(s.user || {}), phone: $("#phone").value.trim() } });
    ui.snackbar(t("done", "휴대폰 번호를 바꿨어요"));
    ui.back();
  };
}
