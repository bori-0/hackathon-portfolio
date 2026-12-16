"""
통합 명령 — 4명이 각자 AI로 만든 것을 main에서 하나로 완성할 때 AI에게 줄 명령 한 개를 만든다.

모으는 것
  - 아직 안 끝난 체크리스트 항목 (역할·담당별)
  - API: 아직 mock인 것, 약속 모양과 다른 것, 경로가 없는 것
  - 화면: 완료가 아닌 화면, 열린 피드백 핀, 코드에서 안 쓰는 이미지, 토큰 밖 색
  - 필수 기능, 시연 순서, 결정 기록
  - 마지막에 `python scripts/check.py` 가 통과할 때까지 반복하라는 지시
"""
from __future__ import annotations

from . import apitest, checks, config, files, store


def build() -> dict:
    spec = config.load_spec()
    cl = checks.checklist()
    roles = {r["id"]: r["label"] for r in spec.get("roles", [])}
    lines: list[str] = []
    add = lines.append

    add(checks.rules_preamble().rstrip())
    add("")
    add(f"# 통합 작업: {spec.get('title', '')}")
    add(f"> {spec.get('one_liner', '')}")
    add("")
    add("지금 브랜치에서 아래 남은 일을 끝내서 시연 가능한 상태로 만들어 줘. 순서: API → 화면 연결 → 디자인 피드백 → 문구·이미지 → 점검.")
    add("입력 파일: project.json(화면·API·표), docs/spec/(요구사항·기능·IA), design/screens/, design/feedback/, design/assets/, design/components/, "
        f"{files.front_dir()}/copy/, 디자인 토큰({(spec.get('design') or {}).get('tokens_file', '')}), docs/decisions.md")
    add("")

    # API
    contract = apitest.contract_status()
    api_rows = []
    for a in contract:
        r = apitest.run(a["id"], None, None) if a.get("exists") is not False else None
        if a.get("exists") is False:
            api_rows.append(f"- `{a['method']} {a['path']}` ({a['id']}): 경로가 아직 없음 → backend/routes/{a['id']}.py")
        elif r and r.get("status") == 0:
            api_rows.append("- 서비스 백엔드가 꺼져 있어 API 상태를 확인하지 못함 → 먼저 켜고 다시 확인")
            break
        elif r and not r.get("contract_ok"):
            bad = [f["path"] for f in r.get("fields", []) if not f["ok"]]
            api_rows.append(f"- `{a['method']} {a['path']}` ({a['id']}): 약속과 다름 ({', '.join(bad) or r.get('status')})")
        elif r and r.get("mock"):
            api_rows.append(f"- `{a['method']} {a['path']}` ({a['id']}): 아직 mock → 진짜 데이터로 (backend/routes/{a['id']}.py, 응답 모양 그대로)")
    add("## 1. API")
    add("\n".join(api_rows) if api_rows else "- 모두 약속과 맞고 진짜 데이터예요")
    add("")

    # 화면·디자인
    sc = [s for s in files.screens() if s["status"] != "done"]
    fb = files.feedback("open")
    unused = [a for a in files.assets() if not a["used"] and not a["missing"]]
    lint = files.token_lint()
    add("## 2. 화면")
    for s in sc:
        add(f"- {s['name']} (`{s.get('route', '')}`, 상태 {s['status']}): {s.get('desc', '')}"
            + (f" · 시안 {s['figma']}" if s.get("figma") else "") + (f" · 메모: {s['notes']}" if s.get("notes") else ""))
    if not sc:
        add("- 모든 화면이 완료로 표시돼 있어요")
    if fb:
        add("")
        add("### 디자인 피드백 (화면 위 핀) — 고친 뒤 해당 파일의 status를 done으로")
        for f in fb:
            el = (f.get("element") or {}).get("selector", "")
            add(f"- [{f['screen']} {f.get('device', '')} x{f['x']}% y{f['y']}%{' ' + el if el else ''}] {f['text']} ({f.get('by') or ''}) → {f['file']}"
                + (f" · 캡처 {f['image']}" if f.get("image") else ""))
    if unused:
        add("")
        add("### 올려 두고 아직 코드에서 안 쓰는 이미지")
        for a in unused:
            add(f"- `{a['file']}` — {a['screen']} 화면 '{a['label']}' ({a['state']})")
    comp_prompt = files.component_prompt()
    if comp_prompt:
        add("")
        add(f"### 아직 코드로 안 만든 컴포넌트 {files.component_unmade()}개")
        add(comp_prompt.split("## 만들 컴포넌트", 1)[-1].strip())
    if lint["count"]:
        add("")
        add(f"### 디자인 토큰 밖 색 {lint['count']}곳 → {lint['tokens_file']}의 변수로 바꾸기")
        for v in lint["violations"][:15]:
            add(f"- {v['file']}:{v['line']} {v['color']}")
    add("")

    # 남은 체크리스트
    open_items = [i for i in cl["items"] if i["status"] not in ("done", "skip")]
    add("## 3. 남은 체크리스트")
    for stage in cl["stages"]:
        its = [i for i in open_items if i.get("stage") == stage]
        if not its:
            continue
        add(f"### {stage}")
        for i in its:
            why = ", ".join(c["why"] for c in i["checks"] if c["ok"] is False)
            add(f"- [{roles.get(i['role'], i['role'])}] {i['title']}" + (f" — 담당 {i['owner']}" if i.get("owner") else "")
                + (f" — 확인 실패: {why}" if why else "") + (f" — 메모: {i['note']}" if i.get("note") else ""))
    add("")

    plan = spec.get("plan") or {}
    must = [f["name"] for f in plan.get("features", []) if f.get("priority") == "must"]
    if must:
        add("## 4. 반드시 동작해야 하는 기능")
        add("\n".join(f"- {m}" for m in must))
        add("")
    demo = (spec.get("demo") or {}).get("steps") or []
    if demo:
        add("## 5. 시연 순서 (이 순서대로 끊김 없이 돼야 함)")
        add("\n".join(f"{n}. {s}" for n, s in enumerate(demo, 1)))
        add("")
    try:
        dec = store.decisions()[:10]
    except Exception:
        dec = []
    if dec:
        add("## 6. 지켜야 할 결정")
        add("\n".join(f"- {d['title']}" + (f" ({d['reason']})" if d.get("reason") else "") for d in dec))
        add("")
    add("## 마무리")
    add("- 끝나면 `python scripts/check.py`를 돌려서 전부 통과할 때까지 고쳐 줘 (PR에서도 같은 검사가 돌아요)")
    add("- 바꾼 파일과 이유를 짧게 정리해 주고, 커밋은 작업 브랜치에 (main 직접 X)")
    return {"prompt": "\n".join(lines), "counts": {"api": len(api_rows), "screens": len(sc), "feedback": len(fb),
                                                  "unused_assets": len(unused), "lint": lint["count"], "items": len(open_items),
                                                  "components": files.component_unmade()}}
