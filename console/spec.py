"""
기획 문서 — 요구사항정의서 · 기능정의서 · AI 기능 명세 · IA(정보구조도) · 핵심 플로우.
형식은 팀 작업 시트(미션 5·6)와 같다. 저장은 docs/spec/*.json (AI가 읽음) + 읽기용 *.md 자동 생성.

  docs/spec/requirements.json   [{id, kind(사용자/비즈니스/기능/비기능), name, desc, priority(Must/Should/Could/Won't), source}]
  docs/spec/features.json       {features: [{id, name, desc, reqs, ai_fail}], ai: {input, output, wait, fail, fix}}
  docs/spec/ia.json             {tabs: [{id, name, does, center}], extras: [{name, label, does}], menu: [{tab, d1, d2, d3,
                                  screen_id, screen_name, desc, features}], flow: {task, order, ai_fail}}
"""
from __future__ import annotations

import io
import json
import os
import re

from . import config, files

KINDS = ["사용자", "비즈니스", "기능", "비기능"]
PRIOS = ["Must", "Should", "Could", "Won't"]
PREFIX = {"사용자": "C", "비즈니스": "B", "기능": "R", "비기능": "N"}


def _rel(name: str) -> str:
    return f"docs/spec/{name}"


def _read(name: str, default):
    p = config.safe_path(_rel(name))
    if not os.path.exists(p):
        return default
    with open(p, encoding="utf-8") as f:
        return json.load(f)


def _write(name: str, data) -> None:
    p = config.safe_path(_rel(name))
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")


def _md(name: str, text: str) -> None:
    p = config.safe_path(_rel(name))
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)


def _cell(s) -> str:
    return str(s or "").replace("|", "\\|").replace("\n", " ").strip()


def ids(text: str) -> list[str]:
    return re.findall(r"[A-Z]{1,5}-\d{1,3}", text or "")


# ------------------------------------------------------------------ 읽기 · 저장
def load() -> dict:
    return {"requirements": _read("requirements.json", []),
            "features": _read("features.json", {"features": [], "ai": {}}),
            "ia": _read("ia.json", {"tabs": [], "extras": [], "menu": [], "flow": {}}),
            "kinds": KINDS, "prios": PRIOS}


def save_requirements(rows: list[dict]) -> None:
    clean = []
    for r in rows:
        if not (r.get("name") or r.get("desc")):
            continue
        kind = r.get("kind") if r.get("kind") in KINDS else "기능"
        prio = r.get("priority") if r.get("priority") in PRIOS else "Should"
        clean.append({"id": (r.get("id") or "").strip(), "kind": kind, "name": (r.get("name") or "").strip(),
                      "desc": (r.get("desc") or "").strip(), "priority": prio, "source": (r.get("source") or "").strip()})
    # 빈 ID는 구분별로 번호를 붙인다 (C-01, B-01, R-01, N-01)
    for c in clean:
        if not c["id"]:
            pre = PREFIX[c["kind"]]
            used = {int(x["id"].split("-")[1]) for x in clean if re.match(rf"^{pre}-\d+$", x["id"])}
            n = next(i for i in range(1, 999) if i not in used)
            c["id"] = f"{pre}-{n:02d}"
    _write("requirements.json", clean)
    lines = ["# 요구사항정의서", "", "> 편집툴 기획 탭에서 고침. '[사용자]로서, 나는 [원하는 것]을 하고 싶다. 그래서 [얻는 것].'", "",
             "| ID | 구분 | 요구사항명 | 요구사항 설명 | 중요도 | 출처 |", "|---|---|---|---|---|---|"]
    lines += [f"| {c['id']} | {c['kind']} | {_cell(c['name'])} | {_cell(c['desc'])} | {c['priority']} | {_cell(c['source'])} |" for c in clean]
    _md("requirements.md", "\n".join(lines) + "\n")


def save_features(data: dict) -> None:
    feats = []
    for f in data.get("features", []):
        if not (f.get("name") or f.get("desc")):
            continue
        feats.append({"id": (f.get("id") or "").strip(), "name": (f.get("name") or "").strip(), "desc": (f.get("desc") or "").strip(),
                      "reqs": ", ".join(ids(f.get("reqs", ""))), "ai_fail": (f.get("ai_fail") or "").strip()})
    used = {int(f["id"][2:]) for f in feats if re.match(r"^F-\d+$", f["id"])}
    for f in feats:
        if not f["id"]:
            n = next(i for i in range(1, 999) if i not in used)
            used.add(n)
            f["id"] = f"F-{n:02d}"
    ai = {k: (data.get("ai") or {}).get(k, "") for k in ("input", "output", "wait", "fail", "fix")}
    _write("features.json", {"features": feats, "ai": ai})
    lines = ["# 기능정의서", "", "> Must 요구사항을 기능 단위로. 정책은 숫자·조건으로, 예외는 빠짐없이.", "",
             "| 기능 ID | 기능 이름 | 기능 설명 | 관련 요구사항 | AI 기능이면: 실패하면? |", "|---|---|---|---|---|"]
    lines += [f"| {f['id']} | {_cell(f['name'])} | {_cell(f['desc'])} | {f['reqs']} | {_cell(f['ai_fail']) or '-'} |" for f in feats]
    lines += ["", "## AI 기능 명세", "", "| 항목 | 내용 |", "|---|---|"]
    for k, label in (("input", "넣는 것 (입력)"), ("output", "나오는 것 (출력)"), ("wait", "기다리는 시간"),
                     ("fail", "실패하면"), ("fix", "사용자가 고칠 수 있나")):
        lines.append(f"| {label} | {_cell(ai[k])} |")
    _md("features.md", "\n".join(lines) + "\n")


def save_ia(data: dict) -> None:
    tabs = [{"id": (t.get("id") or f"탭 {i + 1}").strip(), "name": (t.get("name") or "").strip(), "does": (t.get("does") or "").strip(),
             "center": bool(t.get("center"))} for i, t in enumerate(data.get("tabs", [])) if t.get("name")]
    extras = [{"label": (e.get("label") or "").strip(), "name": (e.get("name") or "").strip(), "does": (e.get("does") or "").strip()}
              for e in data.get("extras", []) if e.get("label") or e.get("name")]
    menu = []
    for m in data.get("menu", []):
        if not (m.get("screen_id") or m.get("screen_name") or m.get("d2")):
            continue
        menu.append({k: (m.get(k) or "").strip() for k in ("tab", "d1", "d2", "d3", "screen_id", "screen_name", "desc")}
                    | {"features": ", ".join(ids(m.get("features", "")))})
    flow = {k: (data.get("flow") or {}).get(k, "") for k in ("task", "order", "ai_fail")}
    _write("ia.json", {"tabs": tabs, "extras": extras, "menu": menu, "flow": flow})
    lines = ["# IA (정보구조도)", "", "## 주요 메뉴", "", "| 탭 | 탭 이름 | 이 탭에서 하는 일 |", "|---|---|---|"]
    lines += [f"| {t['id']}{' (가운데)' if t['center'] else ''} | {_cell(t['name'])} | {_cell(t['does'])} |" for t in tabs]
    lines += [f"| {_cell(e['label'])} | {_cell(e['name'])} | {_cell(e['does'])} |" for e in extras]
    lines += ["", "## 메뉴 구조 · 화면 목록", "", "| 탭 | 1 depth | 2 depth | 3 depth | 화면 ID | 화면 이름 | 설명 | 관련 기능 |",
              "|---|---|---|---|---|---|---|---|"]
    lines += [f"| {_cell(m['tab'])} | {_cell(m['d1'])} | {_cell(m['d2'])} | {_cell(m['d3'])} | {m['screen_id']} | {_cell(m['screen_name'])} | "
              f"{_cell(m['desc'])} | {m['features']} |" for m in menu]
    lines += ["", "## 핵심 플로우", "", f"- 과업: {flow['task']}", f"- 화면 순서: {flow['order']}", f"- AI가 실패하면: {flow['ai_fail']}"]
    _md("ia.md", "\n".join(lines) + "\n")


# ------------------------------------------------------------------ 연결 검사 (요구사항 → 기능 → 화면)
def check() -> dict:
    d = load()
    reqs = d["requirements"]
    feats = d["features"]["features"]
    menu = d["ia"]["menu"]
    linked_reqs = {r for f in feats for r in ids(f["reqs"])}
    screen_feats = {x for m in menu for x in ids(m["features"])}
    # 팀 작업 시트 관례: 기능정의서는 '기능'·'비기능' 요구사항(R-·N-)에 연결한다. 사용자·비즈니스 스토리는 그 근거.
    must_reqs = [r for r in reqs if r["priority"] == "Must" and r["kind"] == "기능"]
    must_feat_ids = {f["id"] for f in feats if any(r["id"] in ids(f["reqs"]) for r in reqs if r["priority"] == "Must")}
    return {
        "req_count": len(reqs), "must_count": len([r for r in reqs if r["priority"] == "Must"]),
        "feature_count": len(feats), "screen_count": len({m["screen_id"] for m in menu if m["screen_id"]}),
        "tab_count": len(d["ia"]["tabs"]),
        "must_without_feature": [r["id"] for r in must_reqs if r["id"] not in linked_reqs],
        "features_without_screen": [f["id"] for f in feats if f["id"] not in screen_feats],
        "must_features_without_screen": sorted(must_feat_ids - screen_feats),
        "screens_without_feature": [m["screen_id"] for m in menu if m["screen_id"] and not m["features"] and m["screen_id"]],
        "unknown_features": sorted(screen_feats - {f["id"] for f in feats}),
        "flow_ok": bool(d["ia"]["flow"].get("order")),
        "tabs_without_screen": [t["name"] for t in d["ia"]["tabs"] if t["name"]
                                and not any((m["d1"] or m["tab"]) == t["name"] and m["screen_id"] for m in menu)],
    }


# ------------------------------------------------------------------ IA → 화면 반영
def screen_key(screen_id: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", screen_id.lower()).strip("-")


def apply_ia(member: str | None) -> dict:
    """IA 화면 목록을 project.json screens · 화면 파일 · 문구 파일 · 체크리스트 항목으로 만든다 (있는 것은 유지)."""
    d = load()
    menu = [m for m in d["ia"]["menu"] if m["screen_id"]]
    if not menu:
        raise ValueError("IA 메뉴 구조에 화면 ID가 있는 줄이 없어요")
    spec = json.loads(json.dumps(config.load_spec()))
    old = {s["id"]: s for s in spec.get("screens", [])}
    tab_names = {t["name"] for t in d["ia"]["tabs"]}
    feats = {f["id"]: f["name"] for f in d["features"]["features"]}
    first_of_tab: set[str] = set()
    new_screens, added = [], []
    for m in menu:
        sid = screen_key(m["screen_id"])
        tab = m["d1"] or m["tab"]
        is_root = tab in tab_names and tab not in first_of_tab
        if is_root:
            first_of_tab.add(tab)
        s = {**old.get(sid, {}), "id": sid, "code": m["screen_id"], "name": m["screen_name"] or m["d2"] or sid,
             "route": old.get(sid, {}).get("route") or ("/" if not new_screens else f"/{sid}"),
             "desc": m["desc"], "tab": tab, "nav": is_root, "ia": True,
             "path": " › ".join(x for x in (m["d2"], m["d3"]) if x),
             "features": ids(m["features"]),
             "apis": old.get(sid, {}).get("apis", [])}
        if sid not in old:
            added.append(sid)
        new_screens.append(s)
    # IA에 없던 기존 화면은 뒤에 남기고(파일 유지) 탭바에서만 뺀다
    keep = [{**s, "nav": False, "ia": False} for s in spec.get("screens", []) if s["id"] not in {x["id"] for x in new_screens}]
    spec["screens"] = new_screens + keep
    seen_routes: set[str] = set()
    for s in spec["screens"]:
        if s["route"] in seen_routes:
            s["route"] = f"/{s['id']}"
        seen_routes.add(s["route"])
    # 체크리스트: 화면마다 '화면 완성' 항목 (없으면 추가)
    cl = spec.setdefault("checklist", [])
    # IA에서 빠진 화면의 '화면 완성' 항목은 뺀다 (화면 파일·시안 기록은 남김)
    gone = {f"screen-{s['id']}" for s in keep}
    removed_items = [c["id"] for c in cl if c["id"] in gone]
    cl[:] = [c for c in cl if c["id"] not in gone]
    by_id = {c["id"]: c for c in cl}
    for s in new_screens:  # 이름이 바뀌면 항목 제목도 따라감
        c = by_id.get(f"screen-{s['id']}")
        if c:
            c["title"] = f"화면 완성: {s['name']} ({s['code']})"
            c["explain"] = s["desc"] or c.get("explain", "")
    have = {c["id"] for c in cl}
    front_role = next((r["id"] for r in spec.get("roles", []) if r["id"] in ("ui", "frontend", "app")), "plan")
    for s in new_screens:
        if f"screen-{s['id']}" not in have:
            cl.append({"id": f"screen-{s['id']}", "role": front_role, "stage": "완성", "title": f"화면 완성: {s['name']} ({s['code']})",
                       "check": "manual", "explain": s["desc"],
                       "todo": ["시안·IA 설명대로 배치", "관련 기능 동작: " + ", ".join(f"{x} {feats.get(x, '')}" for x in s["features"]),
                                "로딩·빈 값·오류 표시", "휴대폰 크기에서 확인"]})
    config.save_spec(spec)
    made = files.sync_screens(spec)
    renamed = [s["id"] for s in new_screens if s["id"] in old and old[s["id"]].get("name") != s["name"]]
    return {"screens": len(new_screens), "added": added, "renamed": renamed, "files": made,
            "hidden": [s["id"] for s in keep], "removed_items": removed_items}


# ------------------------------------------------------------------ 엑셀 가져오기 (팀 작업 시트 형식)
def import_xlsx(data: bytes) -> dict:
    try:
        import openpyxl
    except ImportError:
        raise ValueError("엑셀을 읽으려면 openpyxl이 필요해요: pip install openpyxl")
    wb = openpyxl.load_workbook(io.BytesIO(data), data_only=True)
    out = {"requirements": [], "features": [], "ai": {}, "tabs": [], "extras": [], "menu": [], "flow": {}, "design": {}, "components": []}

    def rows(ws):
        for r in ws.iter_rows(values_only=True):
            yield [("" if v is None else str(v).strip()) for v in r]

    def find_sheet(*keys):
        return next((wb[n] for n in wb.sheetnames if all(k in n for k in keys)), None)

    def is_example(v: str) -> bool:
        return v.startswith("예)")

    ws = find_sheet("M5", "요구사항")
    if ws:
        hdr = None
        for r in rows(ws):
            if not hdr:
                if "ID" in r and "요구사항명" in r:
                    hdr = {k: r.index(k) for k in ("ID", "구분", "요구사항명", "요구사항 설명", "중요도", "출처") if k in r}
                continue
            g = lambda k: r[hdr[k]] if k in hdr and hdr[k] < len(r) else ""
            if not g("ID") and not g("요구사항명"):
                continue
            if is_example(g("ID")):
                continue
            prio = next((p for p in PRIOS if p.lower() == g("중요도").lower()), "Should")
            kind = g("구분") if g("구분") in KINDS else ("기능" if g("ID").startswith("R") else "비기능" if g("ID").startswith("N") else
                                                       "비즈니스" if g("ID").startswith("B") else "사용자")
            out["requirements"].append({"id": g("ID"), "kind": kind, "name": g("요구사항명"), "desc": g("요구사항 설명"),
                                        "priority": prio, "source": g("출처")})
    ws = find_sheet("M5", "기능정의서")
    if ws:
        hdr, ai_mode = None, False
        labels = {"넣는 것": "input", "나오는 것": "output", "기다리는 시간": "wait", "실패하면": "fail", "사용자가 고칠": "fix"}
        for r in rows(ws):
            first = r[0] if r else ""
            if "기능 ID" in r:
                hdr = {k: r.index(k) for k in ("기능 ID", "기능 이름", "기능 설명", "관련 요구사항") if k in r}
                if "기능 이름" not in hdr and "기능명" in r:  # 팀 작업 시트에 따라 '기능명'으로 적힌 경우
                    hdr["기능 이름"] = r.index("기능명")
                hdr["fail"] = next((i for i, v in enumerate(r) if "실패" in v), None)
                continue
            if first.startswith("AI 기능 명세"):
                ai_mode, hdr = True, None
                continue
            if ai_mode:
                key = next((v for k, v in labels.items() if first.startswith(k)), None)
                if key:
                    vals = [v for v in r[1:] if v]
                    out["ai"][key] = vals[-1] if vals else ""
                continue
            if hdr and r and re.match(r"^F-\d+", first):
                g = lambda k: r[hdr[k]] if hdr.get(k) is not None and hdr[k] < len(r) else ""
                out["features"].append({"id": g("기능 ID"), "name": g("기능 이름"), "desc": g("기능 설명"),
                                        "reqs": g("관련 요구사항"), "ai_fail": "" if g("fail") == "-" else g("fail")})
    ws = find_sheet("M6", "IA")
    if ws:
        tab_hdr = None
        menu_hdr, cur_tab, cur_d1 = None, "", ""
        for r in rows(ws):
            # 왼쪽: 탭 표
            if "탭" in r and "탭 이름" in r:
                tab_hdr = {"id": r.index("탭"), "name": r.index("탭 이름"), "does": next(i for i, v in enumerate(r) if "하는 일" in v)}
            elif tab_hdr and len(r) > tab_hdr["name"] and r[tab_hdr["name"]] and not is_example(r[tab_hdr["id"]]):
                tid = r[tab_hdr["id"]]
                if tid.startswith("탭"):
                    out["tabs"].append({"id": re.sub(r"\(.*\)", "", tid).strip(), "name": r[tab_hdr["name"]], "does": r[tab_hdr["does"]],
                                        "center": "가운데" in tid})
                elif tid:
                    out["extras"].append({"label": tid, "name": r[tab_hdr["name"]], "does": r[tab_hdr["does"]]})
            # 오른쪽: 탭별 메뉴 구조
            lab = next((v for v in r if re.match(r"^1 depth \(탭\d+\)", v)), None)
            if lab:
                cur_tab, cur_d1 = lab[lab.index("(") + 1:-1], ""
                continue
            if any(v.startswith("1 depth") for v in r) and "화면 ID" in r:
                c = lambda k: next(i for i, v in enumerate(r) if v.startswith(k))
                menu_hdr = {"d1": c("1 depth"), "d2": c("2 depth"), "d3": c("3 depth"), "screen_id": r.index("화면 ID"),
                            "screen_name": r.index("화면 이름"), "desc": r.index("설명"), "features": r.index("관련 기능")}
                continue
            if menu_hdr:
                g = lambda k: r[menu_hdr[k]] if menu_hdr[k] < len(r) else ""
                if g("screen_id") and re.match(r"^[A-Z]+-\d+", g("screen_id")):
                    if g("d1"):
                        cur_d1 = g("d1")
                    tab_name = next((t["name"] for t in out["tabs"] if t["id"] == cur_tab), cur_d1)
                    out["menu"].append({"tab": tab_name, "d1": cur_d1, "d2": g("d2"), "d3": "" if g("d3") == "-" else g("d3"),
                                        "screen_id": g("screen_id"), "screen_name": g("screen_name"), "desc": g("desc"),
                                        "features": "" if g("features") == "-" else g("features")})
    ws = find_sheet("M6", "플로우")
    if ws:
        comp_mode, last_comp = False, ""
        for r in rows(ws):
            first = r[0] if r else ""
            second = r[1] if len(r) > 1 else ""
            if first == "과업":
                out["flow"]["task"] = second
            elif first == "화면 순서":
                out["flow"]["order"] = second
            elif first.startswith("AI가 실패"):
                out["flow"]["ai_fail"] = second
            elif first in ("주요 색", "글자 색", "배경 색", "글꼴 · 크기", "버튼 모양"):
                out["design"][first] = second
            elif first == "공통 컴포넌트":
                comp_mode = True
            elif comp_mode and first == "컴포넌트":
                continue
            elif comp_mode and (first or second):
                name = first or (last_comp + " (추가)" if not second else second.split("·")[0].strip())
                last_comp = first or last_comp
                out["components"].append({"name": name, "variants": second, "screens": r[2] if len(r) > 2 else "",
                                          "note": r[3] if len(r) > 3 else ""})
    return out


def apply_import(data: dict, parts: list[str]) -> dict:
    done = []
    if "requirements" in parts and data.get("requirements"):
        save_requirements(data["requirements"])
        done.append(f"요구사항 {len(data['requirements'])}개")
    if "features" in parts and data.get("features"):
        save_features({"features": data["features"], "ai": data.get("ai", {})})
        done.append(f"기능 {len(data['features'])}개")
    if "ia" in parts and (data.get("tabs") or data.get("menu")):
        save_ia({"tabs": data.get("tabs", []), "extras": data.get("extras", []), "menu": data.get("menu", []), "flow": data.get("flow", {})})
        done.append(f"탭 {len(data.get('tabs', []))}개 · 화면 {len(data.get('menu', []))}개")
    if "components" in parts and data.get("components"):
        for c in data["components"]:
            files.component_save({"name": c["name"], "variants": c.get("variants", ""), "screens": c.get("screens", ""),
                                  "note": c.get("note", "")}, None, keep_status=True)
        done.append(f"컴포넌트 {len(data['components'])}개")
    return {"done": done}
