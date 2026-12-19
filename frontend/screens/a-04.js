// '회원가입' 화면 (A-04, /a-04) — 약관 동의 → 정보 입력(아이디·비밀번호·이름·주소·휴대폰 번호) → 문자 인증
// 관련 기능: F-06 (docs/spec/features.md) · 이 화면은 이 파일만 고친다 · ①②③ 단계는 이 파일 안에서 바꾼다
// 입력: copy/a-04.json · components/ui.js · design/screens/a-04.json · 주소 검색은 S-31로 갔다 돌아온다 (데모: 인증번호 123456)
import * as ui from "../components/ui.js";

const DEMO_CODE = "123456";
// 시안(171:142 · 171:220 · 171:295)에 맞춘 이 화면 전용 모양 — 알약 CTA · 옅은 단계 바 · 입력 라벨 14 · 도움말 13 · 약관 카드 pad 20
const CSS = `<style>
.fx-a04 .fx-stepper span { background: var(--color-tint); }
.fx-a04 .fx-stepper span.on { background: var(--color-primary); }
.fx-a04 .fx-bottom .fx-btn { border-radius: var(--radius-pill); min-height: 56px; }
.fx-a04 .fx-body.a04-info { gap: 18px; }
.fx-a04 .fx-label { font-size: 14px; }
.fx-a04 .fx-help { font-size: 13px; }
.fx-a04 .fx-input-wrap input { border-radius: 14px; min-height: 56px; font-size: 16px; }
.fx-a04 .fx-input-wrap input[readonly] { background: var(--color-bg); cursor: pointer; }
.fx-a04 .a04-side { min-height: 56px; border-radius: 14px; font-size: 14px; padding: 0 14px; border-color: var(--color-border); }
.fx-a04 .a04-terms { padding: 20px; gap: 4px; }
.fx-a04 .a04-terms .fx-check { min-height: 52px; }
.fx-a04 .a04-terms .fx-check-text { font-size: 16px; font-weight: 700; }
.fx-a04 .a04-terms .fx-check-text small { font-size: 12px; font-weight: 400; }
.fx-a04 .a04-terms .fx-link.small { font-weight: 400; }
.fx-a04 .a04-note { font-size: 13px; display: flex; gap: 8px; align-items: flex-start; padding: 0 4px; }
.fx-a04 .a04-note .fx-badge { font-size: 12px; min-height: 26px; padding: 0 10px; }
.fx-a04 .fx-otp input { min-height: 64px; border-radius: 14px; }
.fx-a04 .a04-resend { min-height: 44px; border-radius: var(--radius-pill); font-size: 14px; padding: 0 14px; border-color: var(--color-border); }
.fx-a04 .a04-resend[disabled] { background: var(--color-bg); color: var(--color-text); border-color: var(--color-border); cursor: default; }
.fx-a04 .a04-rules { border: 1px solid var(--color-border); border-radius: var(--radius-card); padding: 16px; font-size: 13px; line-height: 1.7; color: var(--color-text-muted); }
.fx-a04 .a04-small { font-size: 13px; padding: 0 4px; }
</style>`;

export default async function render(el, screen, { t }) {
  const e = ui.esc;
  const p = ui.params();
  let step = p.step || 1;
  const terms = p.terms || { tos: false, privacy: false, marketing: false };
  const form = { id: "", pw: "", pw2: "", name: "", address: "", addressDetail: "", phone: "", idChecked: false, ...(p.form || {}) };
  if (p.address !== undefined) { form.address = p.address; form.addressDetail = p.addressDetail || ""; }
  let stopTimers = [];
  const clearTimers = () => { stopTimers.forEach((f) => f()); stopTimers = []; };

  function draw() {
    clearTimers();
    const top = ui.topBar({ title: t("title", "회원가입"), step: `${step} / 3` }) +
      `<div style="padding:0 var(--space-page-x)">${ui.stepper(step, 3)}</div>`;
    if (step === 1) drawTerms(top);
    else if (step === 2) drawInfo(top);
    else drawOtp(top);
    // 시연용: 가입·문자 인증을 건너뛰고 로그인된 상태로 홈으로 (실제 가입 아님)
    const skip = document.createElement("button");
    skip.type = "button"; skip.className = "fx-link"; skip.style.cssText = "align-self:center;min-height:44px;font-size:14px;margin-top:8px";
    skip.textContent = t("demo_skip", "시연용으로 건너뛰기 (로그인된 상태로 시작)");
    skip.onclick = () => { clearTimers(); ui.demoLogin(); ui.go("/"); };
    el.querySelector(".fx-body")?.append(skip);
    window.scrollTo(0, 0);
  }
  // 화면 틀 + 뒤로가기는 앞 단계로
  function mk(top, bottom) {
    const b = ui.page(el, { top, bottom, cls: "fx-a04" });
    b.insertAdjacentHTML("beforebegin", CSS);
    el.querySelector("[data-back]").onclick = () => { clearTimers(); if (step > 1) { step -= 1; draw(); } else ui.back(); };
    return b;
  }

  // ① 약관 동의
  function drawTerms(top) {
    const body = mk(top, ui.btn(t("terms_next", "동의하고 계속"), { attrs: 'data-act="next"' }));
    body.innerHTML = `
      <h2 class="fx-h1" style="margin-top:8px;padding:0 4px">${e(t("terms_heading", "약관에 동의해 주세요"))}</h2>
      ${ui.card(`
        ${ui.checkbox("t-all", t("terms_all", "전체 동의"), terms.tos && terms.privacy && terms.marketing, { sub: t("terms_all_sub", "선택 항목 포함") })}
        <hr style="border:0;border-top:1px solid var(--color-tint);margin:4px 0">
        ${ui.checkbox("t-tos", t("terms_tos", "[필수] 이용약관"), terms.tos, { link: "#/s-34" })}
        ${ui.checkbox("t-privacy", t("terms_privacy", "[필수] 개인정보 수집·이용"), terms.privacy, { link: "#/s-34" })}
        ${ui.checkbox("t-marketing", t("terms_marketing", "[선택] 마케팅 정보 받기"), terms.marketing, { sub: t("terms_marketing_sub", "이벤트 · 소식"), link: "#/s-34" })}`, "a04-terms")}
      <p class="fx-note a04-note">${ui.needsCheck(t("needs_check", "확인 필요"))}
        <span>${e(t("terms_note", "특보 알림은 서비스 기능이라 마케팅 수신과 상관없이 받아요. 약관 항목과 문구는 확정 전이에요."))}</span></p>`;
    const all = body.querySelector("#t-all"), ids = { tos: "#t-tos", privacy: "#t-privacy", marketing: "#t-marketing" };
    const next = el.querySelector('[data-act="next"]');
    const sync = () => {
      for (const k in ids) terms[k] = body.querySelector(ids[k]).checked;
      all.checked = terms.tos && terms.privacy && terms.marketing;
      next.disabled = !(terms.tos && terms.privacy);
    };
    all.onchange = () => { for (const k in ids) body.querySelector(ids[k]).checked = all.checked; sync(); };
    for (const k in ids) body.querySelector(ids[k]).onchange = sync;
    sync();
    next.onclick = () => { step = 2; draw(); };
  }

  // ② 정보 입력
  function drawInfo(top, errors = {}) {
    const body = mk(top, ui.btn(t("info_next", "인증번호 받기"), { attrs: 'data-act="next"' }));
    const sideBtn = (act, label) => `<button type="button" class="fx-btn secondary a04-side" data-act="${act}">${e(label)}</button>`;
    body.classList.add("a04-info");
    body.innerHTML = `
      <h2 class="fx-h1" style="margin-top:8px;padding:0 4px">${e(t("info_heading", "가입 정보를 입력해 주세요"))}</h2>
      ${ui.field({ id: "f-id", label: t("id_label", "아이디"), value: form.id, placeholder: t("id_ph", "영문 소문자 · 숫자"), help: form.idChecked ? t("id_ok", "쓸 수 있는 아이디예요") : t("id_help", "영문 소문자와 숫자 4~20자"), error: errors.id, attrs: 'autocomplete="username" autocapitalize="none"', action: sideBtn("dup", t("id_dup", "중복 확인")) })}
      ${ui.field({ id: "f-pw", type: "password", label: t("pw_label", "비밀번호"), value: form.pw, placeholder: t("pw_ph", "8자 이상"), help: t("pw_help", "영문과 숫자를 섞어 8자 이상 · 특수문자는 선택"), error: errors.pw, attrs: 'autocomplete="new-password"' })}
      ${ui.field({ id: "f-pw2", type: "password", label: t("pw2_label", "비밀번호 확인"), value: form.pw2, placeholder: t("pw2_ph", "한 번 더 입력"), error: errors.pw2, attrs: 'autocomplete="new-password"' })}
      ${ui.field({ id: "f-name", label: t("name_label", "이름"), value: form.name, placeholder: t("name_ph", "예: 홍길동"), error: errors.name, attrs: 'autocomplete="name"' })}
      ${ui.field({ id: "f-addr", label: t("addr_label", "양식장 주소"), value: form.address, placeholder: t("addr_ph", "주소 검색을 눌러 주세요"), error: errors.address, attrs: "readonly", action: sideBtn("addr", t("addr_search", "주소 검색")) })}
      ${ui.field({ id: "f-addr2", label: t("addr2_label", "상세 주소"), value: form.addressDetail, placeholder: t("addr2_ph", "동 · 호수 등 (선택)") })}
      ${ui.field({ id: "f-phone", type: "tel", label: t("phone_label", "휴대폰 번호"), value: form.phone, placeholder: t("phone_ph", "010-0000-0000"), help: t("phone_help", "이미 가입된 번호면 로그인 · 아이디 찾기를 안내해요"), error: errors.phone, attrs: 'inputmode="numeric" autocomplete="tel"' })}`;
    const read = () => {
      const v = (id) => body.querySelector(id).value.trim();
      const newId = v("#f-id");
      if (newId !== form.id) form.idChecked = false;
      Object.assign(form, { id: newId, pw: body.querySelector("#f-pw").value, pw2: body.querySelector("#f-pw2").value, name: v("#f-name"), addressDetail: v("#f-addr2"), phone: v("#f-phone") });
    };
    body.querySelector('[data-act="dup"]').onclick = () => {
      read();
      if (!/^[a-z0-9]{4,20}$/.test(form.id)) return drawInfo(top, { id: t("id_err", "영문 소문자와 숫자 4~20자로 넣어 주세요") });
      form.idChecked = true; drawInfo(top);
    };
    const goAddr = () => { read(); ui.go("/s-31", { returnTo: "/a-04", prev: { step: 2, terms, form } }); };
    body.querySelector('[data-act="addr"]').onclick = goAddr;
    body.querySelector("#f-addr").onclick = goAddr;
    el.querySelector('[data-act="next"]').onclick = () => {
      read();
      const er = {};
      if (!/^[a-z0-9]{4,20}$/.test(form.id)) er.id = t("id_err", "영문 소문자와 숫자 4~20자로 넣어 주세요");
      if (!(form.pw.length >= 8 && /[a-zA-Z]/.test(form.pw) && /\d/.test(form.pw))) er.pw = t("pw_err", "영문과 숫자를 섞어 8자 이상으로 넣어 주세요");
      if (form.pw2 !== form.pw || !form.pw2) er.pw2 = t("pw2_err", "비밀번호가 같지 않아요");
      if (!form.name) er.name = t("name_err", "이름을 넣어 주세요");
      if (!form.address) er.address = t("addr_err", "주소 검색으로 양식장 주소를 정해 주세요");
      if (!/^01\d-?\d{3,4}-?\d{4}$/.test(form.phone)) er.phone = t("phone_err", "휴대폰 번호를 확인해 주세요");
      if (Object.keys(er).length) return drawInfo(top, er);
      step = 3; draw();
    };
  }

  // ③ 문자 인증
  function drawOtp(top, error = "") {
    clearTimers();
    const body = mk(top, ui.btn(t("otp_next", "인증하고 계속"), { attrs: 'data-act="next"' }));
    const masked = form.phone.replace(/\D/g, "").replace(/^(\d{3})\d{3,4}(\d{4})$/, "$1-****-$2") || "010-****-1234";
    body.innerHTML = `
      <h2 class="fx-h1" style="margin-top:8px;padding:0 4px">${e(t("otp_heading_1", "문자로 받은 숫자"))}<br>${e(t("otp_heading_2", "6자리를 넣어 주세요"))}</h2>
      <p class="fx-sub" style="margin-top:-10px;padding:0 4px">${e(t("otp_sent", "{phone}로 보냈어요").replace("{phone}", masked))}</p>
      <div class="fx-otp" role="group" aria-label="${e(t("otp_label", "인증번호 6자리"))}">${Array.from({ length: 6 }, (_, i) => `<input inputmode="numeric" maxlength="1" aria-label="${i + 1}" autocomplete="${i ? "off" : "one-time-code"}">`).join("")}</div>
      ${error ? `<p class="fx-help err" role="alert">${e(error)}</p>` : ""}
      <div style="display:flex;justify-content:space-between;align-items:center;padding-left:4px">
        <b style="color:var(--alert-adv-fg);font-size:15px">${e(t("otp_left", "남은 시간"))} <span class="num" data-timer>03:00</span></b>
        <button type="button" class="fx-btn secondary a04-resend" data-act="resend" disabled><span>${e(t("otp_resend", "다시 받기"))} (<span data-re>30</span>${e(t("otp_resend_after", "초 뒤"))})</span></button>
      </div>
      <div class="a04-rules">
        <div>${e(t("otp_rule1", "· 인증번호는 3분 동안 쓸 수 있어요"))}</div>
        <div>${e(t("otp_rule2", "· 다시 받기는 하루 5번까지예요"))}</div>
        <div>${e(t("otp_rule3", "· 5번 틀리면 10분 동안 막혀요"))}</div></div>
      <p class="fx-note a04-small">${e(t("otp_note", "문자 인증은 이 번호의 주인인지만 확인해요. 시연에서는 테스트 인증번호를 쓸 수 있어요."))}</p>`;
    const boxes = [...body.querySelectorAll(".fx-otp input")];
    boxes.forEach((b, i) => {
      b.oninput = () => { b.value = b.value.replace(/\D/g, "").slice(-1); if (b.value && boxes[i + 1]) boxes[i + 1].focus(); };
      b.onkeydown = (ev) => { if (ev.key === "Backspace" && !b.value && boxes[i - 1]) boxes[i - 1].focus(); };
      b.onpaste = (ev) => { const d = (ev.clipboardData.getData("text") || "").replace(/\D/g, "").slice(0, 6); if (d) { ev.preventDefault(); d.split("").forEach((c, j) => (boxes[j].value = c)); boxes[Math.min(d.length, 5)].focus(); } };
    });
    let expired = false;
    stopTimers.push(ui.countdown(body.querySelector("[data-timer]"), 180, () => { expired = true; }));
    const re = body.querySelector('[data-act="resend"]'), reN = body.querySelector("[data-re]");
    let left = 30;
    const h = setInterval(() => { left -= 1; if (reN) reN.textContent = left; if (left <= 0) { clearInterval(h); re.disabled = false; re.textContent = t("otp_resend", "다시 받기"); } }, 1000);
    stopTimers.push(() => clearInterval(h));
    re.onclick = () => { ui.snackbar(t("otp_resent", "인증번호를 다시 보냈어요")); drawOtp(top); };
    el.querySelector('[data-act="next"]').onclick = () => {
      const code = boxes.map((b) => b.value).join("");
      if (expired) return drawOtp(top, t("otp_expired", "인증 시간이 지났어요. 다시 받아 주세요"));
      if (code !== DEMO_CODE) return drawOtp(top, t("otp_wrong", "인증번호가 맞지 않아요"));
      clearTimers();
      ui.setState({ user: { id: form.id, name: form.name, phone: form.phone, address: form.address, addressDetail: form.addressDetail, via: "id", marketing: terms.marketing }, onboarded: false });
      ui.go("/s-11");
    };
    boxes[0].focus();
  }

  window.addEventListener("hashchange", clearTimers, { once: true });
  draw();
}
