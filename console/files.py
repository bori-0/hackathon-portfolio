"""
AI가 읽는 입력 파일 — 편집툴에서 넣은 디자인·문구·피드백은 DB가 아니라 저장소 파일로 저장한다.
각자 노트북의 AI(Claude Code)는 자기 저장소 폴더만 읽기 때문이다.

충돌을 막으려고 '입력 하나 = 파일 하나'로 나눈다 (4명이 각자 커밋해도 같은 파일을 덜 건드림).

  design/screens/<화면id>.json        화면 상태 · 피그마 링크 · 메모
  design/links/<id>.json              프로젝트 단위 피그마/프로토타입 링크
  design/assets/<화면>/<이름>.json     이미지 설명 (어느 버튼, 어떤 상태)  ← 이미지 파일은 <화면폴더>/assets/ui/<화면>/<이름>.<확장자>
  <화면폴더>/copy/<화면id>.json        화면 문구 (키 → 글)
  design/feedback/<id>.json           화면 위 핀 피드백 (위치 %, 글, 상태)
"""
from __future__ import annotations

import base64
import datetime as dt
import json
import os
import re
import secrets

from . import config, live

ID_RE = re.compile(r"^[a-z0-9][a-z0-9_\-]{0,60}$")
IMG_EXT = {"png", "jpg", "jpeg", "webp", "svg", "gif"}
MAX_IMG = 2 * 1024 * 1024
HEX_RE = re.compile(r"#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b")
CODE_EXT = (".css", ".js", ".jsx", ".ts", ".tsx", ".html", ".vue")


def _now() -> str:
    return dt.datetime.now().astimezone().isoformat(timespec="seconds")


def _slug(s: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", (s or "").lower()).strip("-")
    return s[:50] or secrets.token_hex(3)


def _check_id(x: str) -> str:
    if not ID_RE.match(x or ""):
        raise ValueError("이름은 영문 소문자·숫자·-·_ 로 써 주세요 (예: start-button)")
    return x


def _read(rel: str, default=None):
    p = config.safe_path(rel)
    if not os.path.exists(p):
        return default
    with open(p, encoding="utf-8") as f:
        return json.load(f)


def _write(rel: str, data) -> None:
    p = config.safe_path(rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")


def _list(rel_dir: str) -> list[tuple[str, dict]]:
    d = config.safe_path(rel_dir)
    out = []
    if os.path.isdir(d):
        for base, _, names in os.walk(d):
            for n in sorted(names):
                if n.endswith(".json"):
                    rel = os.path.relpath(os.path.join(base, n), config.ROOT).replace(os.sep, "/")
                    try:
                        out.append((rel, _read(rel)))
                    except ValueError:
                        pass
    return out


def front_dir() -> str:
    return (config.load_spec().get("stack") or {}).get("frontend_dir", "frontend")


# ------------------------------------------------------------------ 화면
def screens() -> list[dict]:
    out = []
    for sc in config.load_spec().get("screens", []):
        st = _read(f"design/screens/{sc['id']}.json", {}) or {}
        code = f"{front_dir()}/screens/{sc['id']}.js"
        out.append({**sc, "code_file": code if os.path.exists(os.path.join(config.ROOT, code)) else None,
                    "status": st.get("status", "todo"), "figma": st.get("figma", ""), "notes": st.get("notes", ""), "owner": st.get("owner", ""),
                    "updated_by": st.get("updated_by"), "updated_at": st.get("updated_at")})
    return out


def screen_save(screen_id: str, member: str | None, **fields) -> dict:
    _check_id(screen_id)
    rel = f"design/screens/{screen_id}.json"
    cur = _read(rel, {}) or {}
    for k in ("status", "figma", "notes", "owner"):
        if k in fields and fields[k] is not None:
            cur[k] = fields[k]
    if cur.get("status") not in (None, "todo", "design", "build", "review", "done"):
        raise ValueError("상태 값이 맞지 않아요")
    cur.update(updated_by=member, updated_at=_now())
    _write(rel, cur)
    return cur


# ------------------------------------------------------------------ 링크
def links() -> list[dict]:
    return [{**d, "file": rel} for rel, d in _list("design/links")]


def link_add(name: str, url: str, kind: str, member: str | None) -> dict:
    if not re.match(r"^https?://", url or ""):
        raise ValueError("http(s)로 시작하는 주소를 넣어 주세요")
    lid = _slug(name) if re.search(r"[a-zA-Z0-9]", name or "") else f"{kind}-{secrets.token_hex(2)}"
    rel = f"design/links/{lid}.json"
    if os.path.exists(config.safe_path(rel)):
        rel = f"design/links/{lid}-{secrets.token_hex(2)}.json"
    data = {"name": name or url, "url": url, "kind": kind or "file", "by": member, "at": _now()}
    _write(rel, data)
    return data


def link_delete(rel: str) -> None:
    if not rel.startswith("design/links/") or not rel.endswith(".json"):
        raise ValueError("링크 파일이 아니에요")
    config.safe_path(rel)
    live.delete(rel, None)


# ------------------------------------------------------------------ 이미지
def asset_rel(screen: str, name: str, ext: str) -> str:
    return f"{front_dir()}/assets/ui/{screen}/{name}.{ext}"


def assets() -> list[dict]:
    code = _code_text()
    out = []
    for rel, meta in _list("design/assets"):
        f = meta.get("file", "")
        p = config.safe_path(f) if f else ""
        size = os.path.getsize(p) if p and os.path.exists(p) else None
        used = os.path.basename(f) in code if f else False
        out.append({**meta, "meta": rel, "size": size, "missing": size is None, "used": used})
    return sorted(out, key=lambda a: (a.get("screen", ""), a.get("name", "")))


def asset_upload(screen: str, name: str, ext: str, data_b64: str, label: str, state: str, member: str | None) -> dict:
    _check_id(screen)
    _check_id(name)
    ext = (ext or "").lower().lstrip(".")
    if ext not in IMG_EXT:
        raise ValueError(f"이미지 형식만 올릴 수 있어요: {', '.join(sorted(IMG_EXT))}")
    raw = base64.b64decode(data_b64.split(",", 1)[-1])
    if len(raw) > MAX_IMG:
        raise ValueError(f"파일이 {len(raw) / 1048576:.1f}MB예요. 2MB 아래로 줄여 주세요 (PNG는 TinyPNG 같은 압축, 큰 그림은 WebP 권장)")
    rel = asset_rel(screen, name, ext)
    p = config.safe_path(rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "wb") as f:
        f.write(raw)
    meta = {"file": rel, "screen": screen, "name": name, "label": label or name, "state": state or "default",
            "by": member, "at": _now()}
    _write(f"design/assets/{screen}/{name}.json", meta)
    return {**meta, "size": len(raw)}


def asset_delete(meta_rel: str) -> None:
    if not meta_rel.startswith("design/assets/"):
        raise ValueError("이미지 설명 파일이 아니에요")
    meta = _read(meta_rel, {}) or {}
    if meta.get("file"):
        config.safe_path(meta["file"])
        live.delete(meta["file"], None)
    config.safe_path(meta_rel)
    live.delete(meta_rel, None)


def asset_path(rel: str) -> str:
    if not re.match(rf"^{re.escape(front_dir())}/assets/", rel or ""):
        raise ValueError("이미지 폴더 밖이에요")
    return config.safe_path(rel)


# ------------------------------------------------------------------ 문구
def copy_read() -> list[dict]:
    out = []
    for sc in config.load_spec().get("screens", []):
        out.append({"screen": sc["id"], "name": sc["name"], "file": f"{front_dir()}/copy/{sc['id']}.json",
                    "texts": _read(f"{front_dir()}/copy/{sc['id']}.json", {}) or {}})
    return out


def copy_save(screen: str, texts: dict) -> None:
    _check_id(screen)
    clean = {}
    for k, v in (texts or {}).items():
        k = k.strip()
        if not re.match(r"^[a-zA-Z][\w.\-]{0,60}$", k):
            raise ValueError(f"문구 키 '{k}'는 영문으로 시작하고 영문·숫자·_ . - 만 써요")
        clean[k] = str(v)
    _write(f"{front_dir()}/copy/{screen}.json", clean)


# ------------------------------------------------------------------ 피드백 핀
def feedback(status: str | None = None) -> list[dict]:
    out = [{**d, "file": rel} for rel, d in _list("design/feedback")]
    if status:
        out = [f for f in out if f.get("status", "open") == status]
    return sorted(out, key=lambda f: f.get("at", ""), reverse=True)


def feedback_add(p: dict, member: str | None) -> dict:
    """화면 피드백 하나 = 파일 하나. 그림(shapes, % 좌표) · 가리킨 요소 · 캡처(PNG) · AI 명령을 함께 남긴다."""
    text = (p.get("text") or "").strip()
    if not text:
        raise ValueError("무엇을 바꾸면 좋을지 적어 주세요")
    fid = dt.datetime.now().strftime("%m%d-%H%M%S") + "-" + secrets.token_hex(2)
    shapes = p.get("shapes") or []
    bbox = p.get("bbox") or {"x": p.get("x", 0), "y": p.get("y", 0), "w": 0, "h": 0}
    data = {"id": fid, "screen": p.get("screen", ""), "route": p.get("route", ""), "device": p.get("device", ""),
            "x": round(float(bbox.get("x", 0)) + float(bbox.get("w", 0)) / 2, 1), "y": round(float(bbox.get("y", 0)) + float(bbox.get("h", 0)) / 2, 1),
            "bbox": {k: round(float(bbox.get(k, 0)), 1) for k in ("x", "y", "w", "h")}, "shapes": shapes[:30],
            "element": p.get("element") or None, "scroll": p.get("scroll") or 0,
            "viewport": p.get("viewport") or None,
            "text": text, "status": "open", "by": member, "at": _now()}
    img = p.get("image") or ""
    if img.startswith("data:image/png;base64,"):
        raw = base64.b64decode(img.split(",", 1)[1])
        if len(raw) <= 3 * 1024 * 1024:
            rel = f"design/feedback/{fid}.png"
            pth = config.safe_path(rel)
            os.makedirs(os.path.dirname(pth), exist_ok=True)
            with open(pth, "wb") as f:
                f.write(raw)
            data["image"] = rel
    data["ai_prompt"] = feedback_prompt([data])
    _write(f"design/feedback/{fid}.json", data)
    return data


def feedback_prompt(items: list[dict]) -> str:
    """피드백 → AI 명령. 요소를 알면 '어느 화면의 어느 요소'로, 모르면 위치(%)로 가리킨다."""
    spec = config.load_spec()
    d = front_dir()
    names = {s["id"]: s for s in spec.get("screens", [])}
    tokens = (spec.get("design") or {}).get("tokens_file", "")
    lines = ["아래 화면 피드백을 반영해 줘. 고친 뒤 각 피드백 파일의 \"status\"를 \"done\"으로 바꿔 줘.",
             f"- 색·글꼴은 디자인 토큰({tokens}) 변수만, 문구는 {d}/copy/<화면>.json, 화면 코드는 {d}/screens/<화면>.js(그 화면 파일만)", ""]
    for f in items:
        sc = names.get(f.get("screen"), {})
        where = f"{sc.get('name', f.get('screen'))} 화면 ({f.get('screen')}, {f.get('device', '')})"
        el = f.get("element") or {}
        lines.append(f"### {where}")
        if el:
            desc = el.get("selector", "")
            if el.get("text"):
                desc += f" — 글자 '{el['text']}'"
            lines.append(f"- 가리킨 요소: `{desc}`")
        b = f.get("bbox") or {}
        lines.append(f"- 그린 영역: 화면 왼쪽 위 기준 x {b.get('x', f.get('x'))}% · y {b.get('y', f.get('y'))}%"
                     + (f" · 너비 {b.get('w')}% · 높이 {b.get('h')}%" if b.get("w") else "") + (f" (스크롤 {f.get('scroll')}px)" if f.get("scroll") else ""))
        kinds = sorted({s.get("type") for s in f.get("shapes", []) if s.get("type")})
        if kinds:
            lines.append(f"- 그림: {', '.join({'pen': '자유 그리기', 'rect': '네모', 'arrow': '화살표', 'pin': '핀'}.get(k, k) for k in kinds)}")
        if f.get("image"):
            lines.append(f"- 캡처(그림 포함): `{f['image']}` — 이 이미지를 열어서 위치를 확인")
        lines.append(f"- 요청: {f.get('text')}")
        lines.append(f"- 기록 파일: `design/feedback/{f.get('id')}.json`")
        lines.append("")
    return "\n".join(lines)


def feedback_set(fid: str, status: str, member: str | None) -> dict:
    if status not in ("open", "done", "wontfix"):
        raise ValueError("상태는 open / done / wontfix")
    rel = f"design/feedback/{_check_id(fid)}.json"
    d = _read(rel)
    if d is None:
        raise ValueError("그 피드백이 없어요")
    d.update(status=status, closed_by=member if status != "open" else None, closed_at=_now() if status != "open" else None)
    _write(rel, d)
    return d


# ------------------------------------------------------------------ 점검
def _code_files():
    d = config.safe_path(front_dir())
    for base, dirs, names in os.walk(d):
        dirs[:] = [x for x in dirs if x not in ("node_modules", "dist", ".expo", "assets")]
        for n in names:
            if n.endswith(CODE_EXT):
                yield os.path.join(base, n)


def _code_text() -> str:
    parts = []
    for p in _code_files():
        try:
            with open(p, encoding="utf-8", errors="ignore") as f:
                parts.append(f.read())
        except OSError:
            pass
    return "\n".join(parts)


def token_lint() -> dict:
    """디자인 토큰에 없는 색(#hex)을 화면 코드에서 찾는다 (캔바 '브랜드 통제'처럼 색을 토큰 안으로)."""
    from . import tools
    tokens_file = tools.tokens_path()
    allowed = {t["value"].strip().lower() for t in tools.tokens_read().get("tokens", [])}
    allowed |= {"#fff", "#ffffff", "#000", "#000000"}
    hits = []
    for p in _code_files():
        rel = os.path.relpath(p, config.ROOT).replace(os.sep, "/")
        if rel == tokens_file:
            continue
        with open(p, encoding="utf-8", errors="ignore") as f:
            for i, line in enumerate(f, 1):
                for m in HEX_RE.finditer(line):
                    if m.group(0).lower() not in allowed:
                        hits.append({"file": rel, "line": i, "color": m.group(0)})
    return {"tokens_file": tokens_file, "violations": hits[:200], "count": len(hits)}


# ------------------------------------------------------------------ 화면 파일 맞추기 (IA 반영 후)
def _screens_js(spec: dict) -> str:
    apis = {a["id"]: {"method": a.get("method", "GET"), "path": a["path"], "query": a.get("query", {}), "body": a.get("body")}
            for a in spec.get("api", [])}
    screens = [{"id": x["id"], "name": x["name"], "route": x.get("route", "/"), "desc": x.get("desc", ""), "apis": x.get("apis", []),
                "nav": x.get("nav", True), "tab": x.get("tab", "")} for x in spec.get("screens", [])]
    return ("// project.json screens에서 만든 화면·API 목록 (편집툴 'IA를 화면에 반영'이 다시 씀). nav:false 화면은 탭바에 안 보임\n"
            f"export const SCREENS = {json.dumps(screens, ensure_ascii=False, indent=2)};\n"
            f"export const APIS = {json.dumps(apis, ensure_ascii=False, indent=2)};\n")


def sync_screens(spec: dict) -> list[str]:
    """화면마다 design/screens, copy, (바닐라·PWA) screens/<id>.js 가 없으면 만들고, 화면 목록 파일을 다시 쓴다."""
    d = front_dir()
    stack = (spec.get("stack") or {}).get("frontend", "web-vanilla")
    made = []
    for sc in spec.get("screens", []):
        if not os.path.exists(config.safe_path(f"design/screens/{sc['id']}.json")):
            _write(f"design/screens/{sc['id']}.json", {"status": "todo", "figma": "", "notes": "", "owner": ""})
            made.append(f"design/screens/{sc['id']}.json")
        if not os.path.exists(config.safe_path(f"{d}/copy/{sc['id']}.json")):
            _write(f"{d}/copy/{sc['id']}.json", {"title": sc["name"], "desc": sc.get("desc", "")})
            made.append(f"{d}/copy/{sc['id']}.json")
        if stack in ("web-vanilla", "mobile-pwa"):
            rel = f"{d}/screens/{sc['id']}.js"
            p = config.safe_path(rel)
            if not os.path.exists(p):
                os.makedirs(os.path.dirname(p), exist_ok=True)
                feats = ", ".join(sc.get("features", [])) or "-"
                with open(p, "w", encoding="utf-8", newline="\n") as f:
                    f.write(f"// '{sc['name']}' 화면 ({sc.get('code', sc['id'])}, {sc.get('route', '')}) — {sc.get('desc', '')}\n"
                            f"// 관련 기능: {feats} (docs/spec/features.md) · 이 화면은 이 파일만 고친다\n"
                            f"// 입력: copy/{sc['id']}.json · assets/ui/{sc['id']}/ · components/ · design/screens/{sc['id']}.json · design/feedback/\n"
                            "export default async function render(el, screen, { APIS, call, t, esc, defaultScreen }) {\n"
                            "  // TODO: 시안대로 만들기. 지금은 기본 화면을 보여 준다.\n"
                            "  return defaultScreen(el, screen);\n}\n")
                made.append(rel)
    target = f"{d}/screens.js" if stack in ("web-vanilla", "mobile-pwa") else f"{d}/src/screens.js"
    p = config.safe_path(target)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "w", encoding="utf-8", newline="\n") as f:
        f.write(_screens_js(spec))
    made.append(target)
    return made


# ------------------------------------------------------------------ 컴포넌트 (이미지·링크 → 코드)
COMP_RE = re.compile(r"^[A-Z][A-Za-z0-9]{0,40}$")


UI_WORDS = [("하단 탭 바", "BottomTabBar"), ("하단탭바", "BottomTabBar"), ("상단 바", "TopBar"), ("상단바", "TopBar"), ("탭 바", "TabBar"),
            ("탭바", "TabBar"), ("바텀시트", "BottomSheet"), ("입력창", "Input"), ("검색창", "SearchBar"), ("체크박스", "Checkbox"),
            ("버튼", "Button"), ("카드", "Card"), ("칩", "Chip"), ("선택", "Chip"), ("태그", "Tag"), ("팝업", "Popup"), ("모달", "Modal"),
            ("토스트", "Toast"), ("배지", "Badge"), ("뱃지", "Badge"), ("아이콘", "Icon"), ("목록", "List"), ("리스트", "List"),
            ("헤더", "Header"), ("푸터", "Footer"), ("로딩", "Loading"), ("토글", "Toggle"), ("슬라이더", "Slider"), ("탭", "Tabs"),
            ("시작", "Start"), ("로그인", "Login"), ("장바구니", "Cart"), ("영수증", "Receipt"), ("지도", "Map"), ("프로필", "Profile")]


def comp_name(name: str) -> str:
    """'시작 버튼' 같은 이름도 받되 파일 이름은 PascalCase 영문으로. 흔한 UI 낱말은 영어로 바꾼다 (모르면 빈 값 → Component1 …)."""
    words = re.findall(r"[A-Za-z0-9]+", name or "")
    if words:
        return "".join(w[:1].upper() + w[1:] for w in words)
    rest, parts = name or "", []
    while rest.strip():
        hit = next(((k, v) for k, v in UI_WORDS if rest.strip().startswith(k)), None)
        if hit:
            parts.append(hit[1])
            rest = rest.strip()[len(hit[0]):]
        else:
            rest = rest.strip()[1:]
    return "".join(dict.fromkeys(parts))


def components() -> list[dict]:
    d = front_dir()
    out = []
    for rel, c in _list("design/components"):
        stack = (config.load_spec().get("stack") or {}).get("frontend", "web-vanilla")
        ext = {"web-react": ("src/components", "jsx"), "mobile-expo": ("src/components", "js")}.get(stack, ("components", "js"))
        code = c.get("code") or f"{d}/{ext[0]}/{c.get('file_name', '')}.{ext[1]}"
        made = os.path.exists(config.safe_path(code)) if c.get("file_name") else False
        out.append({**c, "meta": rel, "code": code, "made": made, "status": "made" if made else c.get("status", "todo")})
    return sorted(out, key=lambda c: c.get("name", ""))


def component_save(c: dict, member: str | None, keep_status: bool = False) -> dict:
    name = (c.get("name") or "").strip()
    if not name:
        raise ValueError("컴포넌트 이름을 적어 주세요")
    file_name = (c.get("file_name") or "").strip() or comp_name(name)
    if not file_name:
        n = len(_list("design/components")) + 1
        file_name = f"Component{n}"
    if not COMP_RE.match(file_name):
        raise ValueError("파일 이름은 영문 대문자로 시작하는 PascalCase예요 (예: StartButton)")
    rel = f"design/components/{file_name}.json"
    cur = _read(rel, {}) or {}
    data = {**cur, "name": name, "file_name": file_name,
            "variants": c.get("variants", cur.get("variants", "")), "screens": c.get("screens", cur.get("screens", "")),
            "note": c.get("note", cur.get("note", "")),
            "assets": sorted(set(cur.get("assets", []) + list(c.get("assets", [])))),
            "figma": c.get("figma") or cur.get("figma", ""),
            "status": cur.get("status", "todo") if keep_status else c.get("status", cur.get("status", "todo")),
            "by": cur.get("by") or member, "at": cur.get("at") or _now()}
    _write(rel, data)
    _write_component_index()
    return data


def component_delete(meta_rel: str) -> None:
    if not meta_rel.startswith("design/components/"):
        raise ValueError("컴포넌트 파일이 아니에요")
    config.safe_path(meta_rel)
    live.delete(meta_rel, None)
    _write_component_index()


def _write_component_index() -> None:
    """화면 폴더의 components/index.json — 컴포넌트 미리보기 페이지(components.html)가 읽는다."""
    items = [{"name": c["name"], "file": c["file_name"], "variants": c.get("variants", ""), "made": c["made"]} for c in components()]
    _write(f"{front_dir()}/components/index.json", items)


def component_prompt(names: list[str] | None = None) -> str:
    spec = config.load_spec()
    d = front_dir()
    tokens = (spec.get("design") or {}).get("tokens_file", "")
    stack = (spec.get("stack") or {}).get("frontend", "web-vanilla")
    comps = [c for c in components() if not c["made"] and (not names or c["file_name"] in names)]
    if not comps:
        return ""
    contract = {
        "web-vanilla": f"`{d}/components/<이름>.js`에 `export default function <이름>(props = {{}}) {{ return `<html 문자열>` }}` 하나. "
                       "상태는 props.state('default'|'pressed'|'disabled' …)로 받기",
        "mobile-pwa": f"`{d}/components/<이름>.js`에 `export default function <이름>(props = {{}}) {{ return `<html 문자열>` }}` 하나. "
                      "상태는 props.state로 받기",
        "web-react": f"`{d}/src/components/<이름>.jsx`에 React 함수 컴포넌트 하나 (export default)",
        "mobile-expo": f"`{d}/src/components/<이름>.js`에 React Native 함수 컴포넌트 하나 (export default)",
    }[stack]
    lines = ["이 저장소의 CLAUDE.md 규칙을 먼저 읽어 줘. 아래 디자인 자료를 화면에서 다시 쓸 수 있는 컴포넌트로 만들어 줘.", "",
             "## 규칙",
             f"- 파일: {contract}",
             f"- 색·글꼴·간격은 디자인 토큰({tokens}) 변수만. #색을 직접 쓰지 않기",
             "- 버튼·카드·탭바처럼 모양이 단순한 것은 이미지를 그대로 쓰지 말고 CSS로 다시 만들기. 아이콘·일러스트·사진만 이미지 파일을 쓰기",
             f"- 글자는 props로 받기 (화면에서는 {d}/copy/<화면>.json의 키를 넘김)",
             "- 변형(상태)마다 모양이 달라야 함. 접근성: 버튼은 button 태그, 이미지는 alt",
             f"- 다 만들면 design/components/<이름>.json의 \"status\"를 \"made\"로, 쓰는 화면 파일({d}/screens/<화면>.js)에서 가져다 쓰기",
             f"- 확인: 화면 개발 서버에서 `components.html`을 열면 모든 컴포넌트가 상태별로 보여요", "",
             "## 만들 컴포넌트"]
    for c in comps:
        lines.append(f"### {c['file_name']} — {c['name']}")
        if c.get("variants"):
            lines.append(f"- 변형: {c['variants']}")
        if c.get("screens"):
            lines.append(f"- 쓰는 화면: {c['screens']}")
        for a in c.get("assets", []):
            lines.append(f"- 참고 이미지: `{a}` (파일을 열어서 모양·크기·여백을 보고 맞추기)")
        if c.get("figma"):
            lines.append(f"- 피그마: {c['figma']} — Figma MCP가 연결돼 있으면 이 노드를 읽어서 크기·색·간격을 그대로 가져오기 (없으면 이미지 기준)")
        if c.get("note"):
            lines.append(f"- 메모: {c['note']}")
        lines.append("")
    return "\n".join(lines)


def component_unmade() -> int:
    return len([c for c in components() if not c["made"]])
