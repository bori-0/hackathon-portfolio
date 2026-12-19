// '권한 설정 안내' 화면 (S-30, /s-30) — 쓰는 권한(알림·마이크·카메라·사진·음성 인식)의 상태와 요청하지 않는 권한
// 관련 기능: F-08 · 이 화면은 이 파일만 고친다 · 시안: 피그마 15 내 정보 · 권한 설정 안내 [IA 추가 12/19]
// 입력: copy/s-30.json · components/ui.js · design/screens/s-30.json  (웹에서는 기기 설정으로 바로 가는 링크가 없다)
import * as ui from "../components/ui.js";

async function query(name) {
  // 일부 브라우저(헤드리스 등)에서 query가 끝나지 않아 화면이 빈 채로 남는다 → 0.6초 넘으면 시안 기본 표시
  try { return (await Promise.race([navigator.permissions.query({ name }), new Promise((r) => setTimeout(() => r(null), 600))]))?.state ?? null; } catch { return null; }
}

export default async function render(el, screen, { t }) {
  const body = ui.page(el, { top: ui.topBar({ title: t("title", "권한 설정 안내") }), tab: "me" });
  // 실제 권한 상태를 읽고, 못 읽으면 시안의 기본 표시를 쓴다
  const map = { granted: "on", denied: "off", prompt: "ask" };
  const notif = typeof Notification !== "undefined" ? ({ granted: "on", denied: "off", default: "ask" })[Notification.permission] : null;
  const [micQ, camQ] = await Promise.all([query("microphone"), query("camera")]);
  const mic = map[micQ] || null;
  const cam = map[camQ] || null;
  const pill = (k) => ({
    on: `<span class="fx-badge">${ui.esc(t("p_on", "허용됨"))}</span>`,
    off: `<span class="fx-badge warn">${ui.esc(t("p_off", "허용 안 함"))}</span>`,
    ask: `<span class="fx-badge grey">${ui.esc(t("p_ask", "아직 안 물음"))}</span>`,
    check: `<span class="fx-badge grey">${ui.esc(t("p_check", "확인 필요"))}</span>`,
    never: `<span class="fx-badge grey">${ui.esc(t("p_never", "요청 안 함"))}</span>`,
  })[k];
  const line = (title, sub, k) => `<div class="fx-row" style="cursor:default"><span class="fx-row-text"><b>${ui.esc(title)}</b><small>${ui.esc(sub)}</small></span>${pill(k)}</div>`;
  body.innerHTML = `
    <p class="fx-box-note pre" style="font-weight:700;color:var(--color-text);padding:12px 16px">${ui.esc(t("intro", "필요한 순간에만 권한을 물어봐요."))}</p>
    <h2 class="fx-section-title">${ui.esc(t("sec_used", "쓰는 권한"))}</h2>
    <div class="fx-card flat">
      ${line(t("notif", "알림"), t("notif_sub", "첫 실행 · 특보 알림과 안내"), notif || "on")}
      ${line(t("mic", "마이크"), t("mic_sub", "말하기를 처음 쓸 때 · 말로 폐사·증상 기록"), mic || "off")}
      ${line(t("cam", "카메라"), t("cam_sub", "사진 촬영을 처음 쓸 때"), cam || "ask")}
      ${line(t("gallery", "사진(갤러리)"), t("gallery_sub", "필요할 때만 · 사진 불러오기"), "check")}
      ${line(t("stt", "음성 인식"), t("stt_sub", "필요할 때만 (아이폰) · 기기 내 음성 인식"), "check")}
    </div>
    <h2 class="fx-section-title">${ui.esc(t("sec_unused", "요청하지 않는 권한"))}</h2>
    <div class="fx-card flat">${line(t("unused", "위치 · 연락처 · 통화"), t("unused_sub", "주소는 직접 입력, 전화는 전화 앱으로"), "never")}</div>
    ${ui.btn(t("open_settings", "기기 설정 열기"), { attrs: 'id="open"' })}`;
  body.style.paddingTop = "8px"; // 시안: 본문 위 여백 8
  ui.bind(el);
  el.querySelector("#open").onclick = () => ui.snackbar(t("open_hint", "기기 설정 → 장담 → 권한에서 바꿀 수 있어요"), { ms: 5000 });
}
