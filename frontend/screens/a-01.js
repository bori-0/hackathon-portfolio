// '스플래시' 화면 (A-01, /a-01) — 앱 로고를 보여 준다. 로그인된 기록이 있으면 홈(S-01)으로 바로 간다 [제안]
// 관련 기능: F-06 (docs/spec/features.md) · 이 화면은 이 파일만 고친다
// 입력: copy/a-01.json · assets/ui/common/flatfish-photo.webp · components/ui.js · design/screens/a-01.json
import * as ui from "../components/ui.js";

export default async function render(el, screen, { t }) {
  const next = () => {
    clearTimeout(timer);
    if (location.hash !== "#/a-01") return;
    if (ui.isLoggedIn()) return ui.go("/");
    ui.go(ui.getState().notifAsked ? "/a-03" : "/a-02");
  };
  const body = ui.page(el, { cls: "fx-splash" });
  body.innerHTML = `
    <button class="fx-splash-link" aria-label="${ui.esc(t("start", "시작하기"))}"
      style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;border:0;background:none;font:inherit;color:var(--color-text);cursor:pointer;min-height:70vh">
      <span class="fx-h1" style="font-size:32px">${ui.esc(t("app_name", "장담"))}</span>
      <img src="assets/ui/common/flatfish-photo.webp" alt="${ui.esc(t("fish_alt", "광어 파닥"))}" width="240" height="140" style="object-fit:contain;margin:8px 0" data-pose="1">
      <span class="fx-sub">${ui.esc(t("tagline", "광어 양식장 고수온 전·중·후 관리 도우미"))}</span>
    </button>
    <p class="fx-note center" style="font-size:12px;padding-bottom:8px">${ui.esc(t("footnote", "로그인 기록이 있으면 바로 홈으로 가요 [제안]"))}</p>`;
  const img = body.querySelector("img");
  img.onerror = () => img.remove();
  // 광어 파닥 → Pose=2 꼬리 튕김 (상태변경)
  setTimeout(() => { img.style.transform = "rotate(-6deg)"; img.dataset.pose = "2"; }, 700);
  body.querySelector(".fx-splash-link").onclick = next;
  const timer = setTimeout(next, 2000);
}
