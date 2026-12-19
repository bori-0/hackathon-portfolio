// '로그인' 화면 (A-06, /a-06) — 아이디·비밀번호 로그인. 5번 연속 틀리면 5분간 막는다 [제안]
// 관련 기능: F-06 (docs/spec/features.md) · 이 화면은 이 파일만 고친다
// 입력: copy/a-06.json · components/ui.js · design/screens/a-06.json · 시연 계정: abcfarm / farm1234 (실제 인증 API 없음)
import * as ui from "../components/ui.js";

const KEY = "gh.loginFails", MAX = 5, LOCK_MS = 5 * 60e3;
const DEMO = { id: "abcfarm", pw: "farm1234" };

// 시안(171:519 · 171:578): 알약 버튼 56 · 입력 반경 14 · 잠금 알림 상자(pad 16, 안에 알약 '비밀번호 찾기') · 흐린 틸 '로그인'(막힘) · 아래 왼쪽 정렬 안내 12
const CSS = `<style>
.fx-a06 .fx-btn { border-radius: var(--radius-pill); min-height: 56px; }
.fx-a06 .fx-label { font-size: 14px; }
.fx-a06 .fx-help { font-size: 13px; }
.fx-a06 .fx-input-wrap input { border-radius: 14px; min-height: 56px; font-size: 16px; }
.fx-a06 .fx-input-wrap input[disabled] { background: var(--color-bg); }
.fx-a06 .side { min-height: 56px; border-radius: 14px; font-size: 14px; padding: 0 14px; }
.fx-a06 .side[disabled] { background: var(--color-bg); color: var(--color-text-muted); border-color: var(--color-border); }
.fx-a06 .fx-body { gap: 18px; }
.fx-a06 .fx-btn[data-act="login"][disabled] { background: var(--color-primary); color: var(--color-bg); opacity: .4; }
.fx-a06 .a06-lock { border-radius: 18px; padding: 16px; display: flex; flex-direction: column; gap: 6px; }
.fx-a06 .a06-lock .fx-btn { min-height: 48px; background: var(--color-bg); border-color: var(--color-border-strong); color: var(--color-text); font-size: 15px; margin-top: 4px; }
.fx-a06 .fx-check { min-height: 52px; }
.fx-a06 .fx-check-text { font-size: 15px; font-weight: 700; }
.fx-a06 .fx-check-text small { font-size: 12px; font-weight: 400; }
.fx-a06 .fx-links { color: var(--color-text); gap: 8px; }
.fx-a06 .fx-links .fx-link.u { font-size: 15px; font-weight: 700; text-underline-offset: 3px; }
.fx-a06 .a06-foot { font-size: 12px; line-height: 1.6; padding: 0 4px 8px; margin-top: auto; }
</style>`;

export default async function render(el, screen, { t }) {
  const e = ui.esc;
  const fails = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || "{}"); } catch { return {}; } };
  let stop = null;
  let values = { id: "", pw: "", keep: true };

  function draw(error = "") {
    stop?.();
    const f = fails();
    const lockedLeft = f.until ? Math.ceil((f.until - Date.now()) / 1000) : 0;
    const locked = lockedLeft > 0;
    if (f.until && !locked) sessionStorage.removeItem(KEY);
    const body = ui.page(el, { top: ui.topBar({ title: t("title", "로그인") }), cls: "fx-a06" });
    body.innerHTML = `${CSS}
      <h2 class="fx-h1" style="padding:0 4px">${e(t("heading", "아이디로 로그인"))}</h2>
      ${locked ? `<div class="fx-box-note warn a06-lock" role="alert">
          <b style="font-size:16px">${e(t("lock_title", "비밀번호를 5번 틀렸어요"))}</b>
          <span>${e(t("lock_body", "5분 뒤에 다시 시도하거나 비밀번호를 찾아 주세요."))} ${e(t("lock_left", "남은 시간"))} <b class="num" data-lock>--:--</b></span>
          <button class="fx-btn secondary full" data-go="/a-08">${e(t("find_pw", "비밀번호 찾기"))}</button></div>` : ""}
      ${ui.field({ id: "f-id", label: t("id_label", "아이디"), value: values.id, placeholder: t("id_ph", "아이디"), attrs: 'autocomplete="username" autocapitalize="none"' })}
      ${ui.field({ id: "f-pw", type: "password", label: t("pw_label", "비밀번호"), value: "", placeholder: t("pw_ph", "비밀번호"), error, attrs: 'autocomplete="current-password"' })}
      ${ui.checkbox("f-keep", t("keep", "로그인 상태 유지"), values.keep, { sub: t("keep_sub", "다음부터 바로 홈으로 가요") })}
      ${ui.btn(t("login", "로그인"), { attrs: `data-act="login" ${locked ? "disabled" : ""}` })}
      <div class="fx-links">
        <a class="fx-link u" href="#/a-07">${e(t("find_id", "아이디 찾기"))}</a><span aria-hidden="true">|</span>
        <a class="fx-link u" href="#/a-08">${e(t("find_pw", "비밀번호 찾기"))}</a><span aria-hidden="true">|</span>
        <a class="fx-link u" href="#/a-04">${e(t("signup", "회원가입"))}</a></div>
      <p class="fx-note a06-foot">${e(t("social_note", "카카오 · 구글 · 네이버로 가입했다면 시작 화면의 연동 로그인을 눌러 주세요."))}</p>`;
    ui.bind(el);
    if (locked) stop = ui.countdown(body.querySelector("[data-lock]"), lockedLeft, () => { sessionStorage.removeItem(KEY); draw(); });
    const btn = body.querySelector('[data-act="login"]');
    body.querySelector("#f-pw").onkeydown = (ev) => { if (ev.key === "Enter") btn.click(); };
    btn.onclick = () => {
      values = { id: body.querySelector("#f-id").value.trim(), pw: body.querySelector("#f-pw").value, keep: body.querySelector("#f-keep").checked };
      if (!values.id || !values.pw) return draw(t("empty_err", "아이디와 비밀번호를 넣어 주세요"));
      const s = ui.getState();
      const ok = (values.id === DEMO.id && values.pw === DEMO.pw) || (s.user && !s.user.guest && s.user.id === values.id && values.pw.length >= 8);
      if (!ok) {
        const n = (fails().count || 0) + 1;
        sessionStorage.setItem(KEY, JSON.stringify(n >= MAX ? { count: n, until: Date.now() + LOCK_MS } : { count: n }));
        return draw(t("pw_wrong", "비밀번호가 맞지 않아요 ({n}/{max})").replace("{n}", n).replace("{max}", MAX));
      }
      sessionStorage.removeItem(KEY);
      const user = s.user && s.user.id === values.id ? s.user : { id: values.id, name: t("demo_name", "김제주"), phone: "010-1234-5678", via: "id" };
      ui.setState({ user: { ...user, keep: values.keep }, onboarded: s.user?.id === values.id ? s.onboarded : true });
      ui.go(ui.getState().onboarded ? "/" : "/s-11");
    };
  }
  window.addEventListener("hashchange", () => stop?.(), { once: true });
  draw();
}
