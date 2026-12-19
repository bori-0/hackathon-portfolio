// '앱 정보·문의' 화면 (S-15, /s-15) — 자주 묻는 질문 입구, 문의하기, 약관, 앱 버전
// 관련 기능: F-08, F-10 · 이 화면은 이 파일만 고친다 · 시안: 피그마 15 내 정보 · 앱 정보 · 문의 (문의 채널 [미정])
// 입력: copy/s-15.json · components/ui.js · design/screens/s-15.json
import * as ui from "../components/ui.js";

export default async function render(el, screen, { t }) {
  const body = ui.page(el, { top: ui.topBar({ title: t("title", "앱 정보 · 문의") }), tab: "me" });
  body.innerHTML = `
    <h2 class="fx-section-title">${ui.esc(t("sec_help", "도움말"))}</h2>
    <div class="fx-card flat">${ui.row({ title: t("row_faq", "자주 묻는 질문"), sub: t("row_faq_sub", "특보 기준 · 오늘 할 일 · 신고·지원 · 보험"), go: "/s-17" })}</div>
    <h2 class="fx-section-title">${ui.esc(t("sec_contact", "문의하기"))}</h2>
    <div class="fx-card flat">
      ${ui.row({ title: t("row_kakao", "카카오톡으로 문의"), sub: t("row_kakao_sub", "평일 09:00–18:00"), attrs: 'data-contact="1"' })}
      ${ui.row({ title: t("row_email", "이메일로 문의"), sub: t("row_email_sub", "답변까지 1~2일"), attrs: 'data-contact="1"' })}
    </div>
    <h2 class="fx-section-title">${ui.esc(t("sec_terms", "약관"))}</h2>
    <div class="fx-card flat">
      ${ui.row({ title: t("row_terms", "이용약관"), attrs: 'data-doc="terms" style="min-height:48px"' })}
      ${ui.row({ title: t("row_privacy", "개인정보 처리방침"), attrs: 'data-doc="privacy" style="min-height:48px"' })}
      ${ui.row({ title: t("row_oss", "오픈소스 라이선스"), attrs: 'data-doc="oss" style="min-height:48px"' })}
    </div>
    <h2 class="fx-section-title">${ui.esc(t("sec_app", "앱 정보"))}</h2>
    <div class="fx-card flat">${ui.row({ title: t("row_version", "앱 버전"), sub: t("row_version_sub", "최신 버전이에요"), value: t("version", "1.0.0"), chev: false }).replace('class="fx-row-value"', 'class="fx-row-value" style="font-weight:700;color:var(--color-text);font-size:15px"')}</div>`; // 시안: 버전 숫자는 굵게
  body.style.paddingTop = "8px"; // 시안: 본문 위 여백 8
  ui.bind(el);
  body.querySelectorAll("[data-contact]").forEach((b) => (b.onclick = () => ui.snackbar(t("contact_tbd", "문의 채널은 준비 중이에요 [미정]"))));
  body.querySelectorAll("[data-doc]").forEach((b) => (b.onclick = () => ui.go("/s-34", { doc: b.dataset.doc })));
}
