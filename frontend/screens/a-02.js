// '알림 권한 안내' 화면 (A-02, /a-02) — 알림 권한만 요청한다. 허용·거부 모두 시작 선택으로 간다
// 관련 기능: F-06, F-08 (docs/spec/features.md) · 이 화면은 이 파일만 고친다
// 입력: copy/a-02.json · components/ui.js · design/screens/a-02.json
// 시안(171:35): 위 여백 120 → 제목(24/800)·부제 → 안내 카드(pad 20, 행 간격 16) → 안내 문구 → 버튼 2개(56, 간격 10, 알약) → 맨 아래 캡션
import * as ui from "../components/ui.js";

const CSS = `<style>
.fx-a02 .fx-body { gap: 20px; }
.fx-a02 .fx-btn { border-radius: var(--radius-pill); min-height: 56px; }
.fx-a02 .fx-btn.secondary { border-color: var(--color-border-strong); }
.fx-a02 .a02-item { display: flex; gap: 12px; align-items: center; }
.fx-a02 .a02-item b { font-size: 16px; font-weight: 700; line-height: 1.3; }
.fx-a02 .a02-item small { font-size: 13px; line-height: 1.3; }
.fx-a02 .fx-card { padding: 20px; gap: 16px; }
.fx-a02 .fx-note { font-size: 13px; }
.fx-a02 .a02-foot { font-size: 12px; text-align: center; color: var(--color-text-muted); padding-bottom: 8px; }
</style>`;

export default async function render(el, screen, { t }) {
  const e = ui.esc;
  const item = (n, title, sub) => `<div class="a02-item">
      <span class="fx-num-circle">${n}</span><span class="fx-row-text" style="gap:0"><b>${e(title)}</b><small>${e(sub)}</small></span></div>`;
  const body = ui.page(el, { cls: "fx-a02" });
  body.innerHTML = `${CSS}
    <div style="height:132px;margin-bottom:-20px" aria-hidden="true"></div>
    <div style="display:flex;flex-direction:column;gap:6px;padding:0 4px">
      <h1 class="fx-h1">${e(t("title_1", "특보가 뜨면"))}<br>${e(t("title_2", "바로 알려 드릴게요"))}</h1>
      <p class="fx-sub">${e(t("sub", "알림 권한 하나만 먼저 받을게요."))}</p>
    </div>
    ${ui.card(`
      ${item(1, t("item1_title", "고수온 특보가 바뀔 때"), t("item1_sub", "예비특보 · 주의보 · 경보 · 해제"))}
      ${item(2, t("item2_title", "신고 기한이 다가올 때"), t("item2_sub", "폐사 기록이 있을 때만"))}
      ${item(3, t("item3_title", "건너뛴 설정이 있을 때"), t("item3_sub", "특약 여부 · 수조 정보를 한 번씩"))}`)}
    <p class="fx-note" style="padding:0 4px">${e(t("note_1", "허용하지 않아도 앱은 쓸 수 있어요. 나중에"))} <b>${e(t("note_path", "내 정보 → 내 정보 관리 → 알림"))}</b>${e(t("note_2", "에서 켤 수 있어요."))}</p>
    <div style="display:flex;flex-direction:column;gap:10px">
      ${ui.btn(t("allow", "알림 허용하기"), { attrs: 'data-act="allow"' })}
      ${ui.btn(t("later", "나중에 할게요"), { kind: "secondary", attrs: 'data-act="later"' })}
    </div>
    <div style="flex:1;margin-top:-20px" aria-hidden="true"></div>
    <p class="a02-foot">${e(t("footnote", "허용을 누르면 기기 알림 창이 떠요"))}</p>`;
  const done = () => { ui.setState({ notifAsked: true }); ui.go("/a-03"); };
  el.querySelector('[data-act="allow"]').onclick = async () => {
    try { if ("Notification" in window && Notification.permission === "default") await Notification.requestPermission(); } catch {}
    done();
  };
  el.querySelector('[data-act="later"]').onclick = done;
}
