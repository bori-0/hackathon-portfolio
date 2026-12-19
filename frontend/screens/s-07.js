// '내 정보' 화면 (S-07, /s-07) — 내 정보 관리, 기록, 앱 정보·문의, 수조 정보, 신고 안내로 가는 목록. 관리자 모드 / 직원 모드 / 게스트 유도
// 관련 기능: F-04, F-05, F-07, F-08 · 이 화면은 이 파일만 고친다 · 시안: 피그마 14 내 정보, 05 게스트 · 내 정보 탭
// 입력: copy/s-07.json · components/ui.js · design/screens/s-07.json
import * as ui from "../components/ui.js";

export default async function render(el, screen, { t }) {
  const s = ui.getState();
  // 설정(S-27)에서 고른 글자 크기를 내 정보 탭에 들어올 때도 맞춘다
  document.documentElement.style.zoom = { 크게: "1.12", "아주 크게": "1.25" }[s.fontScale] || "1";
  const guest = !ui.isLoggedIn();
  const top = ui.topBar({ title: t("title", "내 정보"), back: false, right: guest ? "" : `<button class="fx-icon-btn plain" aria-label="${ui.esc(t("settings", "설정"))}" data-go="/s-27">${ui.icon("gear")}</button>` });
  const body = ui.page(el, { top, tab: "me" });

  if (guest) {
    // 시안(05 게스트 · 내 정보 탭, 최신): 옅은 틸 카드 — 왼쪽 자물쇠 원 + 칩 + 한 줄 제목, 설명, [로그인(테두리) | 회원가입(채움)]
    //   아래 목록은 한 카드 안 3줄(아이콘 없음), '기록'은 화살표 대신 '잠김' 배지
    body.innerHTML = `<style>
      .s07g-hero { background: var(--alert-pre-bg); border-color: var(--alert-pre-bg); padding: 18px; gap: 10px; }
      .s07g-head { display: grid; grid-template-columns: 44px 1fr; column-gap: 12px; align-items: center; }
      .s07g-lock { grid-row: span 2; width: 44px; height: 44px; border-radius: 50%; background: var(--color-bg); color: var(--color-primary); display: inline-flex; align-items: center; justify-content: center; }
      .s07g-chip { font-size: 11px; font-weight: 700; color: var(--color-primary); }
      .s07g-hero h2 { font-size: 17px; line-height: 1.4; }
      .s07g-hero .fx-btn { min-height: 44px; border-radius: var(--radius-pill); font-size: 15px; }
      .s07g-list .fx-row { min-height: 62px; padding: 8px 16px; border-radius: 0; }
      .s07g-list .fx-row + .fx-row { border-top: 0; background-image: linear-gradient(var(--color-border), var(--color-border)); background-size: calc(100% - 32px) 1px; background-position: 16px 0; background-repeat: no-repeat; }
      .s07g-list .fx-row-text b { font-size: 15px; }
      .s07g-list .fx-row-text small { font-size: 12px; }
      .s07g-list .chev { color: var(--color-text-muted); }
    </style>
      <section class="fx-card s07g-hero">
        <div class="s07g-head">
          <span class="s07g-lock">${ui.icon("lock", { size: 20 })}</span>
          <span class="s07g-chip">${ui.esc(t("guest_chip", "게스트로 둘러보는 중"))}</span>
          <h2 class="fx-h2">${ui.esc(t("guest_title_1", "가입하면 수조 정보와"))} ${ui.esc(t("guest_title_2", "기록이 저장돼요"))}</h2>
        </div>
        <p style="font-size:13px;color:var(--color-text-muted);line-height:1.5">${ui.esc(t("guest_body", "게스트로 넣은 값은 가입 뒤에도 그대로 이어져요. 해역을 정하지 않아 해역별 특보 알림은 받을 수 없어요."))}</p>
        <div class="fx-btns" style="margin-top:2px">
          <button class="fx-btn secondary" data-go="/a-06">${ui.esc(t("guest_login", "로그인"))}</button>
          <button class="fx-btn primary" data-go="/a-04">${ui.esc(t("guest_signup", "회원가입"))}</button>
        </div>
      </section>
      <div class="fx-card flat s07g-list">
        ${ui.row({ title: t("row_records", "기록"), sub: t("guest_records_sub", "가입하면 볼 수 있어요"), chev: false, attrs: 'data-locked="1"' }).replace("</button>", `${ui.badge(t("locked", "잠김"), "grey")}</button>`)}
        ${ui.row({ title: t("row_report", "신고 안내"), sub: t("guest_report_sub", "미리 보기만 돼요"), go: "/s-09" })}
        ${ui.row({ title: t("row_app", "앱 정보 · 문의"), sub: t("guest_app_sub", "버전 · 문의하기"), go: "/s-15" })}
      </div>`;
    body.style.paddingTop = "4px";
    ui.bind(el);
    body.querySelector("[data-locked]").onclick = () => ui.guestGate(t);
    return;
  }

  const staff = s.mode === "staff";
  const farm = ui.currentFarm();
  const lock = (label) => `<span class="fx-badge grey">${ui.esc(label)}</span>`;
  // 신고 남은 기한: 재난 종료일이 있으면 D-n, 없으면 [0]
  const d = ui.dday(s.reports?.endDate);
  const left = d == null ? "[0]" : String(Math.max(0, d));
  const reportSub = t("row_report_sub", "특약 여부에 따라 S-09 / S-10 · 기한 {n}일 남음").replace("{n}", left);
  const adminOnly = t("admin_only", "관리자만");
  const ROW = "min-height:72px;padding:8px 18px;gap:14px"; // 시안: 358×74 · gap14 · 좌우 18
  const disabledRow = (title, sub, ic) =>
    `<div class="fx-row" aria-disabled="true" style="opacity:.55;cursor:default;${ROW}"><span class="fx-tile">${ui.icon(ic)}</span><span class="fx-row-text"><b>${ui.esc(title)}</b><small>${ui.esc(sub)}</small></span>${lock(adminOnly)}</div>`;

  body.innerHTML = `
    <section class="fx-card" style="padding:20px;gap:16px">
      ${(() => { // 시안(14 내 정보): 프로필 줄 오른쪽 화살표 → 내 정보 관리(S-12). 직원 모드는 관리자만이라 화살표 없이
        const inner = `<img src="assets/ui/common/flatfish-photo.webp" alt="" width="56" height="56" style="border-radius:50%;object-fit:cover;background:var(--color-tint);border:1px solid var(--color-border)">
        <div style="flex:1;min-width:0"><b class="fx-h3">${ui.esc(farm?.name || t("farm_placeholder", "[제주 수산]"))}</b><p class="fx-note">${ui.esc(t("profile_sub", "서귀포 · 광어 양식"))}</p></div>`;
        return staff
          ? `<div style="display:flex;align-items:center;gap:12px">${inner}</div>`
          : `<button type="button" data-go="/s-12" aria-label="${ui.esc(t("row_manage", "내 정보 관리"))}" style="display:flex;align-items:center;gap:12px;width:100%;padding:0;border:0;background:none;text-align:left;color:inherit;font:inherit;cursor:pointer">${inner}${ui.icon("chevR", { size: 20, cls: "chev" })}</button>`;
      })()}
      ${ui.chips("mode", [{ value: "admin", label: t("mode_admin", "관리자 모드") }, { value: "staff", label: t("mode_staff", "직원 모드") }], staff ? "staff" : "admin").replace('class="fx-chips"', 'class="fx-chips seg"')}
    </section>
    ${staff ? `<p class="fx-box-note pre" style="font-weight:700;color:var(--color-text)">${ui.esc(t("staff_note", "직원 모드에서는 기록 입력과 오늘 할 일 체크만 할 수 있어요. 바꾸려면 관리자에게 요청하세요."))}</p>` : ""}
    <div class="fx-card flat">${ui.row({ title: t("row_records", "기록"), sub: staff ? t("row_records_sub_staff", "폐사일지 · 사육관리일지 쓰기") : t("row_records_sub", "폐사일지 · 사육관리일지 (S-08)"), ic: "doc", go: "/s-08", attrs: `style="${ROW}"` })}</div>
    <div class="fx-card flat">${ui.row({ title: t("row_tank", "수조 정보"), sub: staff ? t("row_tank_sub_staff", "보기만 할 수 있어요") : t("row_tank_sub", "수조 수 · 마릿수 · 평균 무게 · 입식일"), ic: "fish", go: "/s-14", attrs: `style="${ROW}"` })}</div>
    <div class="fx-card flat">${staff ? disabledRow(t("row_report", "신고 안내"), reportSub, "alert")
      : ui.row({ title: t("row_report", "신고 안내"), sub: reportSub, ic: "alert", go: "/s-09", attrs: `style="${ROW}"` }).replace('<span class="fx-tile">', '<span class="fx-tile" style="background:var(--alert-adv-bg);color:var(--alert-adv-fg)">')}</div>
    <div class="fx-card flat">${ui.row({ title: t("row_app", "앱 정보 · 문의"), sub: t("row_app_sub", "버전 · 할 일 기준 문서 · 문의하기"), ic: "info", go: "/s-15", attrs: `style="${ROW}"` })}</div>`;
  // 시안: 목록 사이 12px, 상단 바 바로 아래부터 시작
  body.style.gap = "12px"; body.style.paddingTop = "4px";
  body.querySelectorAll(".chev").forEach((c) => (c.style.flex = "none")); // 긴 부제목에 화살표가 눌리지 않게
  ui.bind(el);
  ui.onChips(body, "mode", (v) => { ui.setState({ mode: v }); render(el, screen, { t }); });
}
