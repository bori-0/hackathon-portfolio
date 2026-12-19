// '연동 로그인' 화면 (A-05, /a-05) — 카카오·구글·네이버 로그인. 신규는 약관 동의 → 이름 확인 → 주소 입력, 이미 가입한 사람은 홈으로 간다
// 관련 기능: F-06 (docs/spec/features.md) · 이 화면은 이 파일만 고친다 · ①계정 고르기 ②약관 동의 ③이름·주소는 이 파일 안에서 바꾼다
// 입력: copy/a-05.json · components/ui.js · design/screens/a-05.json · 소셜 로그인은 시연용(실제 연동 없음)
import * as ui from "../components/ui.js";

// 시안(171:347 · 171:392 · 171:469): 알약 버튼 56 · 옅은 단계 바 · 약관 카드 pad 20 · 입력 라벨 14 · 도움말 13 (A-04와 같은 모양)
const CSS = `<style>
.fx-a05 .fx-stepper span { background: var(--color-tint); }
.fx-a05 .fx-stepper span.on { background: var(--color-primary); }
.fx-a05 .fx-btn { border-radius: var(--radius-pill); min-height: 56px; }
.fx-a05 .fx-btn.secondary[data-prov] { border-color: var(--color-border); }
.fx-a05 .fx-btn .letter { width: 24px; height: 24px; font-size: 12px; }
.fx-a05 .fx-btn.secondary .letter { background: var(--color-tint); }
.fx-a05 .fx-btn.naver .letter, .fx-a05 .fx-btn.kakao .letter { background: rgba(0, 0, 0, .1); }
.fx-a05 .fx-body.a05-form { gap: 18px; }
.fx-a05 .fx-label { font-size: 14px; }
.fx-a05 .fx-help { font-size: 13px; }
.fx-a05 .fx-input-wrap input { border-radius: 14px; min-height: 56px; font-size: 16px; }
.fx-a05 .fx-input-wrap input[readonly] { background: var(--color-bg); cursor: pointer; }
.fx-a05 .a05-side { min-height: 56px; border-radius: 14px; font-size: 14px; padding: 0 14px; border-color: var(--color-border); }
.fx-a05 .a05-first { padding: 16px; gap: 6px; }
.fx-a05 .a05-first b { font-size: 15px; font-weight: 700; }
.fx-a05 .a05-first .fx-note { font-size: 13px; }
.fx-a05 .a05-small { font-size: 12px; padding: 0 4px; }
.fx-a05 .a05-terms { padding: 20px; gap: 4px; }
.fx-a05 .a05-terms .fx-check-text { font-size: 16px; font-weight: 700; }
.fx-a05 .a05-terms .fx-check-text small { font-size: 12px; font-weight: 400; }
.fx-a05 .a05-terms .fx-link.small { font-weight: 400; }
.fx-a05 .a05-note { font-size: 13px; display: flex; gap: 8px; align-items: flex-start; padding: 0 4px; }
.fx-a05 .a05-note .fx-badge { font-size: 12px; min-height: 26px; padding: 0 10px; }
</style>`;

export default async function render(el, screen, { t }) {
  const e = ui.esc;
  const p = ui.params();
  let step = p.step || 1;
  let provider = p.provider || "";
  const terms = p.terms || { tos: false, privacy: false, marketing: false };
  const form = { name: "", address: "", addressDetail: "", ...(p.form || {}) };
  if (p.address !== undefined) { form.address = p.address; form.addressDetail = p.addressDetail || ""; }
  const PROV = {
    kakao: { label: t("kakao", "카카오로 계속하기"), letter: "K", kind: "kakao", name: t("kakao_name", "카카오") },
    google: { label: t("google", "구글로 계속하기"), letter: "G", kind: "secondary", name: t("google_name", "구글") },
    naver: { label: t("naver", "네이버로 계속하기"), letter: "N", kind: "naver", name: t("naver_name", "네이버") },
  };

  function mk(top, bottom) {
    const b = ui.page(el, { top, bottom, cls: "fx-a05" });
    b.insertAdjacentHTML("beforebegin", CSS);
    el.querySelector("[data-back]").onclick = () => { if (step > 1) { step -= 1; draw(); } else ui.back(); };
    return b;
  }
  const barTop = (n) => ui.topBar({ title: t("title", "연동 로그인"), step: `${n} / 2` }) + `<div style="padding:0 var(--space-page-x)">${ui.stepper(n, 2)}</div>`;

  function draw() {
    window.scrollTo(0, 0);
    if (step === 1) return drawPick();
    if (step === 2) return drawTerms();
    return drawName();
  }

  // ① 계정 고르기
  function drawPick() {
    const body = mk(ui.topBar({ title: t("title", "연동 로그인") }));
    body.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:6px;padding:0 4px 4px">
        <h2 class="fx-h1">${e(t("pick_heading_1", "어떤 계정으로"))}<br>${e(t("pick_heading_2", "시작할까요?"))}</h2>
        <p class="fx-sub">${e(t("pick_sub", "고른 서비스에서 로그인하면 돌아와요."))}</p></div>
      <div style="display:flex;flex-direction:column;gap:10px">
        ${Object.entries(PROV).map(([k, v]) => `<button class="fx-btn full ${v.kind}" data-prov="${k}"><span class="letter">${v.letter}</span><span>${e(v.label)}</span></button>`).join("")}
      </div>
      ${ui.card(`<b>${e(t("first_title", "처음이면 이렇게 진행돼요"))}</b>
        <p class="fx-note">${e(t("first_flow", "약관 동의 → 이름 확인 → 양식장 주소 → 처음 설정"))}<br>${e(t("first_existing", "이미 가입했다면 바로 홈으로 가요."))}</p>`, "a05-first")}
      <p class="fx-note a05-small">${e(t("pick_note", "연동 로그인은 문자 인증과 비밀번호가 없어요. 로그인을 취소하거나 실패하면 시작 화면으로 돌아가 안내해요."))}</p>`;
    body.querySelectorAll("[data-prov]").forEach((b) => (b.onclick = () => {
      provider = b.dataset.prov;
      const s = ui.getState();
      // 이미 같은 소셜 계정으로 가입했으면 홈으로 (시연: 이 기기에 남은 기록 기준)
      if (s.user && !s.user.guest && s.user.via === provider && s.onboarded) return ui.go("/");
      step = 2; draw();
    }));
  }

  // ② 약관 동의 (A-04 ①과 같은 내용)
  function drawTerms() {
    const body = mk(barTop(1), ui.btn(t("terms_next", "동의하고 계속"), { attrs: 'data-act="next"' }));
    body.innerHTML = `
      <h2 class="fx-h1" style="margin-top:8px;padding:0 4px">${e(t("terms_heading", "약관에 동의해 주세요"))}</h2>
      ${ui.card(`
        ${ui.checkbox("t-all", t("terms_all", "전체 동의"), terms.tos && terms.privacy && terms.marketing, { sub: t("terms_all_sub", "선택 항목 포함") })}
        <hr style="border:0;border-top:1px solid var(--color-tint);margin:4px 0">
        ${ui.checkbox("t-tos", t("terms_tos", "[필수] 이용약관"), terms.tos, { link: "#/s-34" })}
        ${ui.checkbox("t-privacy", t("terms_privacy", "[필수] 개인정보 수집·이용"), terms.privacy, { link: "#/s-34" })}
        ${ui.checkbox("t-marketing", t("terms_marketing", "[선택] 마케팅 정보 받기"), terms.marketing, { sub: t("terms_marketing_sub", "이벤트 · 소식"), link: "#/s-34" })}`, "a05-terms")}
      <p class="fx-note a05-note">${ui.needsCheck(t("needs_check", "확인 필요"))}
        <span>${e(t("terms_note", "특보 알림은 서비스 기능이라 마케팅 수신과 상관없이 받아요. 약관 항목과 문구는 확정 전이에요."))}</span></p>`;
    const all = body.querySelector("#t-all"), ids = { tos: "#t-tos", privacy: "#t-privacy", marketing: "#t-marketing" };
    const next = el.querySelector('[data-act="next"]');
    const sync = () => {
      for (const k in ids) terms[k] = body.querySelector(ids[k]).checked;
      all.checked = terms.tos && terms.privacy && terms.marketing;
      next.disabled = !(terms.tos && terms.privacy);
    };
    all.onchange = () => { for (const k in ids) body.querySelector(ids[k]).checked = all.checked; sync(); };
    for (const k in ids) body.querySelector(ids[k]).onchange = sync;
    sync();
    next.onclick = () => { step = 3; draw(); };
  }

  // ③ 이름 · 주소
  function drawName(errors = {}) {
    if (!form.name) form.name = t("demo_nickname", "제주광어");
    const pv = PROV[provider] || PROV.kakao;
    const body = mk(barTop(2), ui.btn(t("name_next", "다음"), { attrs: 'data-act="next"' }));
    const sideBtn = `<button type="button" class="fx-btn secondary a05-side" data-act="addr">${e(t("addr_search", "주소 검색"))}</button>`;
    body.classList.add("a05-form");
    body.innerHTML = `
      <h2 class="fx-h1" style="margin-top:8px;padding:0 4px">${e(t("name_heading_1", "이름과 양식장 주소를"))}<br>${e(t("name_heading_2", "확인해 주세요"))}</h2>
      ${ui.field({ id: "f-name", label: t("name_label", "이름"), value: form.name, help: t("name_help", "{provider}는 닉네임이 들어와요. 본인 이름으로 고쳐 주세요.").replace("{provider}", pv.name), error: errors.name, attrs: 'autocomplete="name"' })}
      ${ui.field({ id: "f-addr", label: t("addr_label", "양식장 주소"), value: form.address, placeholder: t("addr_ph", "주소 검색을 눌러 주세요"), help: t("addr_help", "소셜 계정으로는 주소를 받을 수 없어서 따로 입력해요"), error: errors.address, attrs: "readonly", action: sideBtn })}
      ${ui.field({ id: "f-addr2", label: t("addr2_label", "상세 주소"), value: form.addressDetail, placeholder: t("addr2_ph", "동 · 호수 등 (선택)") })}`;
    const read = () => { form.name = body.querySelector("#f-name").value.trim(); form.addressDetail = body.querySelector("#f-addr2").value.trim(); };
    const goAddr = () => { read(); ui.go("/s-31", { returnTo: "/a-05", prev: { step: 3, provider, terms, form } }); };
    body.querySelector('[data-act="addr"]').onclick = goAddr;
    body.querySelector("#f-addr").onclick = goAddr;
    el.querySelector('[data-act="next"]').onclick = () => {
      read();
      const er = {};
      if (!form.name) er.name = t("name_err", "이름을 넣어 주세요");
      if (!form.address) er.address = t("addr_err", "주소 검색으로 양식장 주소를 정해 주세요");
      if (Object.keys(er).length) return drawName(er);
      ui.setState({ user: { id: `${provider}-user`, name: form.name, address: form.address, addressDetail: form.addressDetail, via: provider, marketing: terms.marketing }, onboarded: false });
      ui.go("/s-11");
    };
  }

  draw();
}
