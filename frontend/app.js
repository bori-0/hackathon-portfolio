// 화면 뼈대: 해시 주소(#/경로)로 화면을 바꾼다. 화면 하나 = 파일 하나 (screens/<화면id>.js).
// 이 파일(app.js)은 여러 명이 고치지 않는다. 화면을 만들 때는 그 화면 파일만 고친다 (병합 충돌 방지).
import { SCREENS, APIS } from "./screens.js";
import { call } from "./api.js";
import { loadCopy } from "./copy.js";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const AI_API = "record_draft";
const AI_IN = "text", AI_OUT = "draft";

async function defaultScreen(el, screen, t = (k, d) => d) {
  el.innerHTML = `<div class="card"><h2>${esc(t("title", screen.name))}</h2><p class="muted">${esc(t("desc", screen.desc))}</p></div>`;
  for (const id of screen.apis) {
    const api = APIS[id];
    if (!api) continue;
    if (id === AI_API) { chatBox(el, api); continue; }
    const box = document.createElement("div");
    box.className = "card";
    box.innerHTML = `<b>${esc(api.method)} ${esc(api.path)}</b> <span class="muted">불러오는 중…</span>`;
    el.append(box);
    try {
      const { data, mock } = await call(api);
      box.innerHTML = `<b>${esc(api.method)} ${esc(api.path)}</b> ${mock ? '<span class="mock">mock</span>' : ""}<pre>${esc(JSON.stringify(data, null, 2))}</pre>`;
    } catch (e) {
      box.innerHTML = `<b>${esc(api.path)}</b> <span class="muted">${esc(e.message)} — 서비스 백엔드(8010)가 켜져 있나요?</span>`;
    }
  }
}

function chatBox(el, api) {
  const box = document.createElement("div");
  box.className = "card";
  box.innerHTML = `<div class="chat" id="chat"></div><form id="f" style="display:flex;gap:8px;margin-top:12px"><input id="m" placeholder="메시지"><button>보내기</button></form>`;
  el.append(box);
  box.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    const m = box.querySelector("#m"), text = m.value.trim();
    if (!text) return;
    m.value = "";
    const chat = box.querySelector("#chat");
    chat.insertAdjacentHTML("beforeend", `<div class="bubble me">${esc(text)}</div>`);
    try {
      const { data, mock } = await call(api, { body: { [AI_IN]: text } });
      chat.insertAdjacentHTML("beforeend", `<div class="bubble ai">${esc(data[AI_OUT])} ${mock ? '<span class="mock">mock</span>' : ""}</div>`);
    } catch (err) { chat.insertAdjacentHTML("beforeend", `<div class="bubble ai">${esc(err.message)}</div>`); }
  };
}

async function route() {
  const path = location.hash.replace(/^#/, "") || "/";
  const screen = SCREENS.find((s) => s.route === path) || SCREENS[0];
  $("#nav").innerHTML = SCREENS.filter((s) => s.nav !== false || s === screen).map((s) => `<a href="#${s.route}" class="${s === screen ? "on" : ""}">${esc(s.name)}</a>`).join("");
  const el = $("#view");
  const t = await loadCopy(screen.id);
  let mod = null;
  try { mod = await import(`./screens/${screen.id}.js`); } catch (e) { console.warn("화면 파일 없음:", screen.id, e); }
  if (!mod?.default) return defaultScreen(el, screen, t);
  mod.default(el, screen, { APIS, call, t, esc, defaultScreen: (e, s) => defaultScreen(e, s, t) });
}
window.addEventListener("hashchange", route);
route();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
