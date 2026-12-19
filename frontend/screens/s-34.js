// '약관' 화면 (S-34, /s-34) — 이용약관 · 개인정보 처리방침 · 오픈소스 라이선스 (params.doc = "terms" | "privacy" | "oss")
// 관련 기능: F-10 · 이 화면은 이 파일만 고친다 · 시안: 피그마 15 S-15 약관 3종 [IA 추가 12/19] · 본문은 확정 전 자리표시
// 입력: copy/s-34.json · components/ui.js · design/screens/s-34.json
import * as ui from "../components/ui.js";

export default async function render(el, screen, { t }) {
  const doc = ui.params().doc || "terms";
  const title = { terms: t("terms_title", "이용약관"), privacy: t("privacy_title", "개인정보 처리방침"), oss: t("oss_title", "오픈소스 라이선스") }[doc] || t("terms_title", "이용약관");
  const body = ui.page(el, { top: ui.topBar({ title }), tab: "me" });
  const meta = `<p class="fx-note">${ui.esc(t("meta", "시행일 [2026.00.00] · 버전 [1.0]"))}</p>`;
  const art = (h, p) => `<div style="display:flex;flex-direction:column;gap:4px"><b style="font-size:16px">${ui.esc(h)}</b><p class="fx-note">${ui.esc(p)}</p></div>`;

  if (doc === "privacy") {
    const kv = (k, v) => `<div style="display:grid;grid-template-columns:112px 1fr;gap:8px;font-size:14px"><span class="muted">${ui.esc(k)}</span><b>${ui.esc(v)}</b></div>`;
    body.innerHTML = `${meta}
      <section class="fx-card" style="background:var(--alert-pre-bg);border-color:transparent;padding:16px 18px;gap:8px">
        <b style="color:var(--color-primary)">${ui.esc(t("summary", "한눈에 보기"))}</b>
        ${kv(t("pv_collect", "모으는 정보"), t("pv_collect_v", "이름 · 휴대폰 번호 · 양식장 주소 · 수조와 기록"))}
        ${kv(t("pv_use", "쓰는 곳"), t("pv_use_v", "특보 알림 · 신고 서류 채우기"))}
        ${kv(t("pv_keep", "보관 기간"), t("pv_keep_v", "탈퇴하면 바로 지워요 · [법정 보관 항목 확인 필요]"))}
        ${kv(t("pv_not", "모으지 않는 정보"), t("pv_not_v", "위치 · 연락처 · 통화 기록"))}
      </section>
      <section class="fx-card" style="padding:18px;gap:14px">
        ${art(t("pv_1", "1. 개인정보의 처리 목적"), t("pv_1_b", "[본문]"))}
        ${art(t("pv_2", "2. 처리 항목 및 보유 기간"), t("pv_2_b", "[본문]"))}
        ${art(t("pv_3", "3. 제3자 제공"), t("pv_3_b", "[본문] 신고 서류를 보낼 때만 지자체·수협에 제공해요. [확인 필요]"))}
      </section>`;
  } else if (doc === "oss") {
    const libs = [1, 2, 3, 4].map((n) => [t(`oss_lib_${n}`, `[라이브러리 이름 ${n}]`), t(`oss_lic_${n}`, "[라이선스 종류] · [버전]")]);
    libs.push([t("oss_font", "[글꼴] Noto Sans KR"), t("oss_font_lic", "SIL Open Font License 1.1")]);
    body.innerHTML = `
      <p class="fx-note">${ui.esc(t("oss_intro", "이 앱은 아래 오픈소스 소프트웨어를 사용해요."))}</p>
      <div class="fx-card flat">${libs.map(([a, b]) => `<div class="fx-row" style="cursor:default"><span class="fx-row-text"><b>${ui.esc(a)}</b><small>${ui.esc(b)}</small></span></div>`).join("")}</div>`;
  } else {
    body.innerHTML = `${meta}
      <section class="fx-card" style="padding:18px;gap:14px">
        ${art(t("tm_1", "제1조 (목적)"), t("tm_1_b", "[약관 본문] 이 약관은 장담 앱의 이용 조건과 절차를 정해요."))}
        ${art(t("tm_2", "제2조 (서비스 내용)"), t("tm_2_b", "[약관 본문] 수온·특보 안내, 오늘 할 일, 기록, 신고 안내, 출하 판단 계산을 제공해요."))}
        ${art(t("tm_3", "제3조 (책임의 한계)"), t("tm_3_b", "[약관 본문] 앱의 계산과 안내는 참고용이에요. 최종 판단과 신고는 어가와 지자체가 해요."))}
        ${art(t("tm_4", "제4조 ~"), t("tm_4_b", "[약관 본문 이어짐]"))}
      </section>`;
  }
  body.style.paddingTop = "8px"; // 시안: 본문 위 여백 8
  ui.bind(el);
}
