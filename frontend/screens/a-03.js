// '시작 선택' 화면 (A-03, /a-03) — 회원가입 / 연동 로그인 / 게스트 로그인 버튼과 "이미 계정이 있으신가요? 로그인" 링크
// 관련 기능: F-06 (docs/spec/features.md) · 이 화면은 이 파일만 고친다
// 입력: copy/a-03.json · assets/ui/common/flatfish-photo.webp · components/ui.js · design/screens/a-03.json
// 시안(171:92): 로고 묶음(358×428, 가운데) → 버튼 묶음(회원가입 · 로그인 링크 · 연동 로그인 · 게스트 점선, 알약 56) → 게스트 안내 캡션
import * as ui from "../components/ui.js";

const CSS = `<style>
.fx-a03 .fx-body { gap: 0; }
.fx-a03 .fx-btn { border-radius: var(--radius-pill); min-height: 56px; }
.fx-a03 .fx-btn.secondary { border-color: var(--color-border-strong); }
.fx-a03 .fx-btn.dashed { border: 1px dashed var(--color-border-strong); }
.fx-a03 .a03-login { margin: 12px 0; font-size: 15px; color: var(--color-text-muted); text-align: center; }
.fx-a03 .a03-login a { color: var(--color-text); font-weight: 700; text-decoration: underline; text-underline-offset: 3px; }
</style>`;

export default async function render(el, screen, { t }) {
  const e = ui.esc;
  const body = ui.page(el, { cls: "fx-a03" });
  body.innerHTML = `${CSS}
    <div style="height:428px;max-height:52vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px">
      <span class="fx-h1" style="font-size:28px">${e(t("app_name", "장담"))}</span>
      <img src="assets/ui/common/flatfish-photo.webp" alt="${e(t("fish_alt", "광어 파닥"))}" width="240" height="150" style="object-fit:contain;cursor:pointer;transition:transform .2s">
      <span class="fx-sub">${e(t("tagline", "오늘 할 일부터 신고 기한까지 한 번에"))}</span>
    </div>
    <div style="display:flex;flex-direction:column;gap:10px">
      ${ui.btn(t("signup", "회원가입"), { attrs: 'data-go="/a-04"' })}
      <p class="a03-login">${e(t("have_account", "이미 계정이 있으신가요?"))} <a href="#/a-06">${e(t("login", "로그인"))}</a></p>
      ${ui.btn(t("social", "연동 로그인"), { kind: "secondary", attrs: 'data-go="/a-05"' })}
      ${ui.btn(t("guest", "게스트로 둘러보기"), { kind: "dashed", attrs: 'data-act="guest"' })}
      <button type="button" class="fx-link" data-act="demo" style="align-self:center;min-height:44px;font-size:15px">${e(t("demo_skip", "시연용으로 건너뛰기 (로그인된 상태로 시작)"))}</button>
    </div>
    <p class="fx-note center" style="font-size:12px;margin-top:28px">${e(t("guest_note", "게스트는 보기와 계산만 되고 저장은 안 돼요"))}</p>`;
  const img = body.querySelector("img");
  img.onerror = () => img.remove();
  img.onclick = () => { img.style.transform = img.style.transform ? "" : "rotate(-6deg)"; }; // Pose=2 꼬리 튕김
  ui.bind(el);
  el.querySelector('[data-act="guest"]').onclick = () => { ui.setState({ user: { guest: true } }); ui.go("/"); };
  el.querySelector('[data-act="demo"]').onclick = () => { ui.demoLogin(); ui.go("/"); };
}
