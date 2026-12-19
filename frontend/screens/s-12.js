// '내 정보 관리' 화면 (S-12, /s-12) — 프로필, 휴대폰 번호, 해역·특약 설정, 양식장 관리로 가는 목록
// 관련 기능: F-08 · 이 화면은 이 파일만 고친다 · 시안: 피그마 15 내 정보 · 내 정보 관리 (알림·권한·로그아웃·탈퇴는 S-27 설정으로 나뉨)
// 입력: copy/s-12.json · components/ui.js · design/screens/s-12.json
import * as ui from "../components/ui.js";

const mask = (p) => (p ? String(p).replace(/^(\d{3})-?\d{3,4}-?(\d{4})$/, "$1-****-$2") : "010-****-1234");

export default async function render(el, screen, { t }) {
  const s = ui.getState();
  const farm = ui.currentFarm();
  const body = ui.page(el, { top: ui.topBar({ title: t("title", "내 정보 관리") }), tab: "me" });
  const regionShort = (s.region || "").includes("남") || s.region === "서귀포" ? t("region_south", "남부") : (s.region || t("region_south", "남부"));
  const ins = { 가입: t("ins_yes", "특약 있음"), 미가입: t("ins_no", "특약 없음"), 모름: t("ins_unknown", "특약 모름") }[s.insurance] || t("ins_no", "특약 없음");
  body.innerHTML = `
    <section class="fx-card" style="padding:20px">
      <div style="display:flex;align-items:center;gap:12px">
        <img src="assets/ui/common/flatfish-photo.webp" alt="" width="56" height="56" style="border-radius:50%;object-fit:cover;background:var(--color-tint);border:1px solid var(--color-border)">
        <div><b class="fx-h3">${ui.esc(farm?.name || t("farm_placeholder", "[제주 수산]"))}</b><p class="fx-note">${ui.esc(t("profile_sub", "서귀포 · 광어 양식"))}</p></div>
      </div>
    </section>
    <h2 class="fx-section-title">${ui.esc(t("sec_account", "계정"))}</h2>
    <div class="fx-card flat">
      ${ui.row({ title: t("row_profile", "내 프로필"), sub: t("row_profile_sub", "이름 · 양식장 주소 · 휴대폰 번호"), go: "/s-28" })}
      ${ui.row({ title: t("row_phone", "휴대폰 번호"), value: mask(s.user?.phone), go: "/s-13", attrs: 'style="min-height:48px"' })}
    </div>
    <h2 class="fx-section-title">${ui.esc(t("sec_farm", "양식"))}</h2>
    <div class="fx-card flat">
      ${ui.row({ title: t("row_region", "해역 · 특약 설정"), sub: t("row_region_sub", "특보 해역 · 고수온 특약"), value: `${regionShort} · ${ins}`, go: "/s-29" })}
      ${ui.row({ title: t("row_farms", "양식장 관리"), sub: t("row_farms_sub", "양식장 추가 · 이름 바꾸기"), value: t("farm_count", "{n}곳").replace("{n}", s.farms.length), go: "/s-25" })}
    </div>`;
  body.style.paddingTop = "8px"; // 시안: 본문 위 여백 8
  ui.bind(el);
}
