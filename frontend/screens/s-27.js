// '설정' 화면 (S-27, /s-27) — 알림 켜기·끄기, 글자 크기, 권한 설정 안내, 로그아웃, 회원 탈퇴 (IA S-12에서 나눔)
// 관련 기능: F-08 · 이 화면은 이 파일만 고친다 · 시안: 피그마 15 내 정보 · 설정 / 알림 끄기 확인 / 로그아웃 확인 / 회원 탈퇴 확인 [IA 추가 12/19]
// 입력: copy/s-27.json · components/ui.js · design/screens/s-27.json
import * as ui from "../components/ui.js";

// 글자 크기: ui.css 글자가 px 단위라 화면 전체 확대(zoom)로 키운다 — 보통 1 · 크게 1.12 · 아주 크게 1.25
const SCALE = { 보통: "1", 크게: "1.12", "아주 크게": "1.25" };
export const applyFontScale = (v) => { document.documentElement.style.zoom = SCALE[v] || "1"; };
const asSheet = () => document.querySelectorAll(".fx-dim").forEach((d) => d.classList.add("bottom"));

export default async function render(el, screen, { t }) {
  const s = ui.getState();
  const notif = { alert: true, report: true, skipped: false, todo: true, ...(s.notif || {}) };
  const font = s.fontScale || "보통";
  applyFontScale(font);
  const body = ui.page(el, { top: ui.topBar({ title: t("title", "설정") }), tab: "me" });
  const sizeChip = (v, label, px) => `<button type="button" class="fx-chip ${font === v ? "on" : ""}" data-value="${v}" role="radio" aria-checked="${font === v}" style="font-size:${px}px">${ui.esc(label)}</button>`;
  body.innerHTML = `
    <h2 class="fx-section-title">${ui.esc(t("sec_notif", "알림"))}</h2>
    <div class="fx-card flat">${[
      ui.toggle("n-alert", t("n_alert", "고수온 특보"), notif.alert, t("n_alert_sub", "특보 단계가 바뀔 때 · 끄면 한 번 더 확인해요")),
      ui.toggle("n-report", t("n_report", "신고 기한"), notif.report, t("n_report_sub", "시·군·구 신고 마감 전")),
      ui.toggle("n-skipped", t("n_skipped", "건너뛴 설정 안내"), notif.skipped, t("n_skipped_sub", "특약 여부 · 수조 정보를 한 번씩")),
      ui.toggle("n-todo", t("n_todo", "오늘 할 일"), notif.todo, t("n_todo_sub", "매일 06:30")),
    ].map((h, i) => h.replace('class="fx-toggle-row"', `class="fx-toggle-row" style="min-height:62px;padding:8px 16px;${i ? "border-top:1px solid var(--color-border)" : ""}"`)).join("")}
    </div>
    <p class="fx-note" style="margin-top:-8px">${ui.esc(t("notif_help", "알림 권한을 거부했다면 기기 설정에서 먼저 켜야 해요."))}</p>
    <h2 class="fx-section-title">${ui.esc(t("sec_screen", "화면"))}</h2>
    <div class="fx-card">
      <b style="font-size:16px">${ui.esc(t("font_size", "글자 크기"))}</b>
      <div class="fx-chips seg" role="radiogroup" data-chips="font">${sizeChip("보통", t("font_normal", "보통"), 15)}${sizeChip("크게", t("font_large", "크게"), 16)}${sizeChip("아주 크게", t("font_xlarge", "아주 크게"), 17)}</div>
    </div>
    <h2 class="fx-section-title">${ui.esc(t("sec_perm", "권한"))}</h2>
    <div class="fx-card flat">${ui.row({ title: t("row_perm", "권한 설정 안내"), sub: t("row_perm_sub", "알림 · 마이크 · 카메라"), go: "/s-30" })}</div>
    <h2 class="fx-section-title">${ui.esc(t("sec_info", "정보"))}</h2>
    <div class="fx-card flat">${ui.row({ title: t("row_app", "앱 정보 · 문의"), sub: t("row_app_sub", "버전 · 할 일 기준 문서 · 문의하기"), go: "/s-15" })}</div>
    <h2 class="fx-section-title">${ui.esc(t("sec_account", "계정"))}</h2>
    <div class="fx-card flat">
      ${ui.row({ title: t("row_logout", "로그아웃"), sub: t("row_logout_sub", "시작 화면으로 돌아가요"), attrs: 'id="logout"' })}
      ${ui.row({ title: t("row_withdraw", "회원 탈퇴"), sub: t("row_withdraw_sub", "기록과 수조 정보가 모두 삭제돼요"), attrs: 'id="withdraw"' }).replace("<b>", '<b style="color:var(--alert-warn-bg)">')}
    </div>`;
  body.style.paddingTop = "8px"; // 시안: 본문 위 여백 8
  ui.bind(el);
  const $ = (q) => body.querySelector(q);
  const save = (k, v) => ui.setState((st) => ({ notif: { ...notif, ...(st.notif || {}), [k]: v } }));

  $("#n-alert").onchange = async (e) => {
    if (e.target.checked) return save("alert", true);
    e.target.checked = true; // 확인 전까지 켜 둔다
    const box = ui.confirmBox({
      title: t("off_title", "고수온 특보 알림을 끌까요?"),
      body: ui.esc(t("off_body", "끄면 고수온 특보를 받지 못해요. 특보 단계는 홈에서만 볼 수 있어요.")),
      ok: t("off_ok", "끄기"), cancel: t("off_cancel", "켜 두기"),
    });
    asSheet();
    if (await box) { e.target.checked = false; save("alert", false); }
  };
  // 시안: 신고 기한 알림을 끌 때도 확인 시트 (경고 상자 + '그래도 끄기' 빨간 버튼) — 10일 기한은 CLAUDE.md F-05 기준
  $("#n-report").onchange = async (e) => {
    if (e.target.checked) return save("report", true);
    e.target.checked = true;
    const box = ui.confirmBox({
      title: t("report_off_title", "신고 기한 알림을 끌까요?"),
      body: ui.esc(t("report_off_body", "신고 기한을 놓칠 수 있어요.")),
      extra: `<p class="fx-box-note warn">${ui.esc(t("report_off_warn", "시·군·구 신고는 재난 종료일부터 10일 안에 해야 해요."))}</p>`,
      ok: t("report_off_ok", "그래도 끄기"), cancel: t("cancel", "취소"), danger: true,
    });
    asSheet();
    const h = document.querySelector(".fx-dim .fx-modal h2");
    if (h) { h.style.cssText = "display:flex;align-items:center;gap:8px"; h.insertAdjacentHTML("afterbegin", `<span style="color:var(--alert-warn-bg);display:inline-flex">${ui.icon("bell", { size: 20 })}</span>`); }
    if (await box) { e.target.checked = false; save("report", false); }
  };
  $("#n-skipped").onchange = (e) => save("skipped", e.target.checked);
  $("#n-todo").onchange = (e) => save("todo", e.target.checked);

  ui.onChips(body, "font", (v) => { ui.setState({ fontScale: v }); applyFontScale(v); });

  $("#logout").onclick = async () => {
    const unsaved = (ui.getState().records || []).filter((r) => r.unsaved).length;
    const box = ui.confirmBox({
      title: t("logout_title", "로그아웃할까요?"),
      body: ui.esc(t("logout_body", "기록은 그대로 있어요. 다시 로그인하면 이어서 볼 수 있어요.")),
      extra: unsaved ? `<p class="fx-box-note warn" style="font-weight:700">${ui.esc(t("logout_unsaved", "저장 안 된 기록이 {n}개 있어요").replace("{n}", unsaved))}</p>` : "",
      ok: t("logout_ok", "로그아웃"), cancel: t("cancel", "취소"),
    });
    asSheet();
    if (!(await box)) return;
    ui.setState({ user: null });
    ui.go("/a-03");
  };
  $("#withdraw").onclick = async () => {
    const box = ui.confirmBox({
      title: t("withdraw_title", "정말 탈퇴할까요?"),
      body: ui.esc(t("withdraw_body", "기록과 수조 정보가 모두 삭제되고 복구할 수 없어요. 연동 계정이면 소셜 연동도 함께 해제돼요.")),
      ok: t("withdraw_ok", "탈퇴하기"), cancel: t("cancel", "취소"), danger: true,
    });
    asSheet();
    if (!(await box)) return;
    localStorage.removeItem("gh.state.v1");
    applyFontScale("보통");
    ui.go("/a-01");
  };
}
