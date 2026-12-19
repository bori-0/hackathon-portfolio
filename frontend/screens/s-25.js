// '양식장 관리' 화면 (S-25, /s-25) — 내 양식장 목록, 이름 바꾸기(시트), 삭제(확인 창), 양식장 추가(params.mode = "add")
// 관련 기능: F-07 · 이 화면은 이 파일만 고친다 · 시안: 피그마 11 S-25 양식장 관리 · 추가 · 이름 바꾸기 · 삭제 확인 [IA 추가 12/19]
// 입력: copy/s-25.json · components/ui.js · design/screens/s-25.json  (주소 검색은 S-31에서 돌아온다)
import * as ui from "../components/ui.js";

// 주소 → 특보 해역 · 관측소 (IA S-11: 시·군 단위로 시작 [추정] · 확인 필요)
function seaOf(addr = "") {
  if (/한림|대정|한경|애월/.test(addr)) return { sea: "제주 서부 해역", station: "모슬포" };
  if (/구좌|성산|표선|우도/.test(addr)) return { sea: "제주 동부 해역", station: "성산포" };
  if (/서귀포|남원|안덕|중문/.test(addr)) return { sea: "제주 남부 해역", station: "서귀포" };
  if (/제주시|조천/.test(addr)) return { sea: "제주 북부 해역", station: "제주" };
  return null;
}

// 확인 창을 시안처럼 아래에서 올라오는 시트 모양으로 (ui.confirmBox는 열리자마자 body에 붙는다)
const asSheet = () => document.querySelectorAll(".fx-dim").forEach((d) => d.classList.add("bottom", "s25-sheet"));
// 시안(11 · S-25) 크기: 카드 패딩 16/18 · 반경 18 · 동그라미 글자 44 · 버튼 40 · 추가 버튼 52 · 칸 이름 13 · 입력 48
const CSS = `
.s25 .fx-body { gap: 14px; padding-top: 4px; }
.s25 .fx-section-title { font-size: 13px; font-weight: 500; margin: 4px 4px -4px; color: var(--color-text-muted); }
.s25:not(.s25-add) .fx-section-title { font-weight: 700; color: var(--color-text); } /* 시안: 목록의 "내 양식장 n곳"은 굵게 */
.s25 .s25-card { padding: 16px 18px; border-radius: 18px; gap: 14px; }
.s25 .s25-av { flex: none; width: 44px; height: 44px; border-radius: 50%; background: var(--color-tint); color: var(--color-primary); font-size: 18px; font-weight: 800; display: inline-flex; align-items: center; justify-content: center; }
.s25 .s25-name { font-size: 17px; font-weight: 800; }
.s25 .s25-sub { font-size: 13px; color: var(--color-text-muted); line-height: 1.45; }
.s25 .s25-card .fx-btn.sm { min-height: 40px; border-radius: 16px; font-size: 15px; }
.s25 .s25-card .fx-btn.tint { color: var(--color-text); }
.s25 #add { background: var(--alert-pre-bg); color: var(--color-primary); border-radius: 16px; gap: 2px; }
.s25 .fx-box-note.caution { font-size: 13px; padding: 12px 14px; }
.s25-add .s25-step { color: var(--color-primary); font-weight: 700; font-size: 13px; }
.s25-add .fx-label { font-size: 13px; font-weight: 500; }
.s25-add .fx-input-wrap input { min-height: 48px; font-size: 16px; padding: 0 14px; }
.s25-add #addr { background: var(--color-bg); cursor: pointer; }
.s25-add .s25-auto { background: var(--alert-pre-bg); border-radius: 18px; padding: 16px 18px; gap: 6px; }
.s25-add .s25-auto .fx-badge { background: var(--color-bg); }
.s25-add .fx-chip { min-height: 40px; font-size: 15px; }
.s25-add .fx-help { font-size: 13px; }
.s25-add #save { border-radius: 16px; }
.s25-add #skip { color: var(--color-text-muted); font-weight: 500; font-size: 15px; }
.s25-sheet .fx-modal p { font-size: 14px; }
.s25-sheet .fx-input-wrap input { min-height: 48px; border-color: var(--color-primary); }
.s25-sheet .fx-box-note.warn { font-weight: 700; }
.s25-sheet .fx-modal-btns .fx-btn { border-radius: var(--radius-pill); }
.s25-sheet .fx-btn.secondary { border-color: var(--color-border-strong); }
.s25-sheet .fx-btn.danger { background: var(--alert-adv-fg); }
`;
if (!document.getElementById("css-s-25")) document.head.insertAdjacentHTML("beforeend", `<style id="css-s-25">${CSS}</style>`);

export default async function render(el, screen, { t }) {
  const p = ui.params();
  if (p.mode === "add") return renderAdd(el, screen, t, p);
  const s = ui.getState();
  const body = ui.page(el, { top: ui.topBar({ title: t("title", "양식장 관리") }), tab: "me", cls: "s25" });
  const last = s.farms.length <= 1;
  body.innerHTML = `
    <h2 class="fx-section-title">${ui.esc(t("count", "내 양식장 {n}곳").replace("{n}", s.farms.length))}</h2>
    ${s.farms.map((f) => {
      const sea = seaOf(f.addr);
      return `<section class="fx-card s25-card">
        <div style="display:flex;align-items:center;gap:12px">
          <span class="s25-av">${ui.esc((f.name || "?")[0])}</span>
          <div style="flex:1"><b class="s25-name">${ui.esc(f.name)}</b>
            <p class="s25-sub">${ui.esc([f.addr, sea?.sea?.replace(" 해역", ""), t("tanks", "수조 {n}개").replace("{n}", f.tanks ?? 0)].filter(Boolean).join(" · "))}</p></div>
          ${f.id === s.farmId ? ui.badge(t("current", "지금 보는 곳")) : ""}
        </div>
        <div class="fx-btns">
          <button class="fx-btn sm tint" data-rename="${f.id}">${ui.esc(t("rename", "이름 바꾸기"))}</button>
          <button class="fx-btn sm danger-text" data-del="${f.id}" ${last ? "disabled" : ""}>${ui.esc(t("delete", "삭제"))}</button>
        </div>
      </section>`;
    }).join("")}
    <button class="fx-btn tint full" id="add"><span>+ ${ui.esc(t("add", "양식장 추가하기"))}</span></button>
    <p class="fx-box-note caution">${ui.esc(t("note", "마지막 남은 양식장 1곳은 삭제할 수 없어요. 삭제하면 그 양식장의 기록도 함께 지워져요."))}</p>`;
  ui.bind(el);
  body.querySelector("#add").onclick = () => ui.go("/s-25", { mode: "add" });

  // 이름 바꾸기: 확인 창(아래 시트 모양) 안 입력칸 — 창이 닫히면 입력칸이 사라지므로 입력할 때마다 값을 잡아 둔다
  body.querySelectorAll("[data-rename]").forEach((b) => {
    b.onclick = () => {
      const f = ui.getState().farms.find((x) => x.id === +b.dataset.rename);
      let typed = f.name;
      const box = ui.confirmBox({
        title: t("rename_title", "양식장 이름 바꾸기"),
        body: ui.esc(t("rename_body", "홈과 기록, 신고 서류에 이 이름으로 보여요.")),
        extra: `<span class="fx-input-wrap"><input id="farm-name" value="${ui.esc(f.name)}" aria-label="${ui.esc(t("rename_label", "양식장 이름"))}" maxlength="20"></span>`,
        ok: t("save", "저장"), cancel: t("cancel", "취소"),
      });
      asSheet();
      const inp = document.getElementById("farm-name");
      inp.oninput = () => (typed = inp.value);
      inp.focus(); inp.select();
      box.then((yes) => {
        const name = typed.trim();
        if (!yes || !name) return;
        ui.setState((st) => ({ farms: st.farms.map((x) => (x.id === f.id ? { ...x, name } : x)) }));
        ui.snackbar(t("renamed", "이름을 바꿨어요"));
        render(el, screen, { t });
      });
    };
  });

  body.querySelectorAll("[data-del]").forEach((b) => (b.onclick = async () => {
    const st = ui.getState();
    if (st.farms.length <= 1) return;
    const f = st.farms.find((x) => x.id === +b.dataset.del);
    const box = ui.confirmBox({
      title: t("del_title", "{name}을 삭제할까요?").replace("{name}", f.name),
      body: ui.esc(t("del_body", "이 양식장의 수조 {n}개와 기록이 함께 지워져요.").replace("{n}", f.tanks ?? 0)),
      extra: `<p class="fx-box-note warn">${ui.esc(t("del_warn", "지운 양식장은 복구할 수 없어요"))}</p>`,
      ok: t("del_ok", "삭제하기"), cancel: t("cancel", "취소"), danger: true,
    });
    asSheet();
    if (!(await box)) return;
    ui.setState((s2) => {
      const farms = s2.farms.filter((x) => x.id !== f.id);
      return { farms, farmId: s2.farmId === f.id ? farms[0].id : s2.farmId };
    });
    ui.snackbar(t("deleted", "양식장을 삭제했어요"));
    render(el, screen, { t });
  }));
}

function renderAdd(el, screen, t, p) {
  const d = { name: p.name || "", address: p.address || "", addressDetail: p.addressDetail || "", insurance: p.insurance || "", layout: p.layout || "2 × 4" };
  const body = ui.page(el, { top: ui.topBar({ title: t("add_title", "양식장 추가") }), tab: "me", cls: "s25 s25-add" });
  const sea = seaOf(d.address);
  body.innerHTML = `
    <p class="s25-step">${ui.esc(t("add_step", "1 / 3 · 기본 정보"))}</p>
    ${ui.field({ id: "name", label: t("add_name", "양식장 이름"), value: d.name, placeholder: t("add_name_ph", "예: 한림수산") })}
    ${ui.field({ id: "addr", label: t("add_addr", "주소"), value: [d.address, d.addressDetail].filter(Boolean).join(" "), placeholder: t("add_addr_ph", "주소 검색을 눌러 주세요"), attrs: "readonly",
      action: `<button type="button" class="fx-icon-btn plain" id="find" aria-label="${ui.esc(t("find", "주소 검색"))}" style="position:absolute;right:6px">${ui.icon("search")}</button>` })}
    <section class="fx-card tint tight s25-auto">
      <div>${ui.badge(t("auto", "주소에서 자동"))}</div>
      <b class="fx-h3">${ui.esc(sea ? sea.sea : t("sea_unknown", "주소를 넣으면 해역을 찾아요"))}</b>
      <p class="fx-note">${ui.esc(sea ? t("station", "수온 관측소: {s}").replace("{s}", sea.station) : t("station_unknown", "수온 관측소: —"))} ${sea ? ui.needsCheck(t("needs_check", "확인 필요")) : ""}</p>
    </section>
    <h2 class="fx-section-title">${ui.esc(t("ins_title", "고수온 특약 · 건너뛰기 가능"))}</h2>
    ${ui.chips("ins", [{ value: "가입", label: t("ins_yes", "가입") }, { value: "미가입", label: t("ins_no", "미가입") }, { value: "모름", label: t("ins_unknown", "모르겠어요") }], d.insurance)}
    <h2 class="fx-section-title">${ui.esc(t("tank_title", "수조 정보 · 건너뛰기 가능"))}</h2>
    ${ui.field({ id: "layout", label: t("layout", "양식동 × 수조"), value: d.layout, placeholder: t("layout_ph", "예: 2 × 4"), help: t("layout_help", "나중에 수조 정보에서 바꿀 수 있어요") })}
    ${ui.btn(t("add_save", "저장하고 새 양식장 홈으로"), { attrs: 'id="save"' })}
    <button class="fx-link" id="skip" style="align-self:center">${ui.esc(t("skip", "건너뛰기"))}</button>`;
  ui.bind(el);
  const $ = (s) => body.querySelector(s);
  const snap = () => ({ mode: "add", name: $("#name").value, address: d.address, addressDetail: d.addressDetail, insurance: d.insurance, layout: $("#layout").value });
  ui.onChips(body, "ins", (v) => (d.insurance = v));
  const find = () => ui.go("/s-31", { ...snap(), returnTo: "/s-25" });
  $("#find").onclick = find;
  $("#addr").onclick = find;
  $("#skip").onclick = () => ui.go("/");
  $("#save").onclick = () => {
    const name = $("#name").value.trim();
    if (!name) { $("#name").focus(); return ui.snackbar(t("need_name", "양식장 이름을 넣어 주세요")); }
    if (!d.address) return ui.snackbar(t("need_addr", "주소 검색으로 주소를 정해 주세요"));
    const m = $("#layout").value.match(/(\d+)\s*[×x*]\s*(\d+)/);
    const st = ui.getState();
    const id = Math.max(0, ...st.farms.map((f) => f.id)) + 1;
    const addrShort = d.address.replace(/^제주특별자치도\s*/, "").split(" ").slice(0, 2).join(" ");
    const farm = { id, name, addr: addrShort, address: d.address, addressDetail: d.addressDetail, tanks: m ? +m[1] * +m[2] : 0, insurance: d.insurance || "모름" };
    ui.setState({ farms: [...st.farms, farm], farmId: id });
    ui.snackbar(t("added", "새 양식장을 추가했어요"));
    ui.go("/");
  };
}
