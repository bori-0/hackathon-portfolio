#!/usr/bin/env python3
"""
project.json(기획안에서 만든 스펙) → 해커톤 저장소 한 벌.

    python scaffold.py project.json <만들 폴더> [--force] [--git]

만드는 것
  console/            팀 편집툴 (홈: 대시보드·체크리스트 / 역할 탭 / 깃허브 / 설정)
  backend/            서비스 백엔드 (FastAPI). 계약(api)마다 가짜 데이터(mock) 스텁 → 화면이 첫날부터 붙는다
  frontend/ 또는 app/ 스택별 화면 뼈대 (web-vanilla, web-react, mobile-pwa, mobile-expo)
  ai/                 프롬프트·평가 세트 (AI 서비스일 때)
  db/schema/*.sql     표 만들기 SQL (CREATE TABLE IF NOT EXISTS)
  docs/               plan.md, decisions.md
  CLAUDE.md README.md .env.example .gitignore requirements.txt .github/
  project.json        기본값·체크리스트를 채운 최종 스펙 (편집툴이 읽는 원본)

표준 라이브러리만 쓴다 (어느 컴퓨터에서나 python만 있으면 돌아감).
이미 있는 파일은 건드리지 않는다 (--force면 덮어씀. console/은 항상 최신으로 교체).
"""
from __future__ import annotations

import argparse
import hashlib
import copy
import json
import os
import re
import shutil
import subprocess
import sys
import textwrap

HERE = os.path.dirname(os.path.abspath(__file__))
# 스킬 안: scripts/../assets · 저장소 안(tools/scaffold): tools/scaffold/assets
ASSETS = os.path.join(HERE, "assets") if os.path.isdir(os.path.join(HERE, "assets")) else os.path.join(HERE, os.pardir, "assets")

# ------------------------------------------------------------------ 기본값
TOOLS_BY_ROLE = {
    "plan": ["plan.spec", "plan.ia", "plan.doc", "plan.decisions", "plan.demo"],
    "ui": ["design.screens", "design.assets", "design.components", "design.copy", "design.figma", "design.tokens", "design.feedback", "api.tester"],
    "design": ["design.screens", "design.figma", "design.assets", "design.copy", "design.tokens", "design.feedback"],
    "frontend": ["frontend.preview", "design.feedback", "api.tester", "design.copy", "design.assets"],
    "app": ["app.preview", "design.feedback", "api.tester", "design.copy", "design.assets"],
    "backend": ["api.contract", "api.tester", "db.browser"],
    "data": ["db.browser", "db.quality", "api.tester"],
    "ai": ["ai.playground", "ai.prompts", "ai.evals"],
}
ROLE_LABEL = {"plan": "기획", "ui": "디자인·프론트", "design": "디자인", "frontend": "프론트", "app": "앱", "backend": "백엔드", "data": "데이터", "ai": "AI"}
ROLE_DESC = {
    "plan": "요구사항·기능정의서와 IA로 범위를 정하고, 결정을 기록하고, 시연·발표를 책임져요",
    "ui": "시안(피그마·이미지)을 컴포넌트와 화면 코드로 바꾸고, 문구·토큰·피드백을 관리해요 (바이브코딩)",
    "design": "화면 흐름과 디자인 토큰(색·글꼴·간격)을 정하고 시안을 관리해요",
    "frontend": "화면을 만들고 연결 약속(API)대로 데이터를 붙여요",
    "app": "모바일 화면을 만들고 연결 약속(API)대로 데이터를 붙여요",
    "backend": "연결 약속(API)을 지키는 API와 DB 표를 만들어요",
    "data": "데이터를 모으고 DB에 넣고 품질을 확인해요",
    "ai": "프롬프트를 만들고, AI 답을 시험하고, 평가 세트로 품질을 지켜요",
}
PRESETS = {
    "ai-service": ["plan", "ui", "backend", "ai"],
    "mobile-app": ["plan", "ui", "backend"],
    "web-service": ["plan", "ui", "backend"],
    "data-dashboard": ["plan", "design", "backend", "data"],
}
STACK_DEFAULT = {"ai-service": "web-vanilla", "mobile-app": "mobile-pwa", "web-service": "web-vanilla", "data-dashboard": "web-vanilla"}
STACK_DIR = {"web-vanilla": "frontend", "web-react": "frontend", "mobile-pwa": "frontend", "mobile-expo": "app"}
# 기본 고정 스택: Python(서버·도구) + JSON(설정·데이터) + PostgreSQL, 화면은 HTML·JS 기본 구조 하나 (React·Expo는 고르지 않음)
FIXED_STACK = {"web-react": "web-vanilla", "mobile-expo": "mobile-pwa"}
STACK_PORT = {"web-vanilla": 5500, "web-react": 5173, "mobile-pwa": 5500, "mobile-expo": 8081}
STAGES = ["초기 세팅", "준비", "첫 연결", "완성", "발표"]


def slug(s: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", (s or "").lower()).strip("-")
    return s or "x"


def fill_defaults(spec: dict) -> dict:
    s = copy.deepcopy(spec)
    s.setdefault("name", slug(s.get("title", "team-project")))
    s.setdefault("title", s["name"])
    s.setdefault("type", "web-service")
    s.setdefault("lead", None)   # GitHub·서버 담당 (편집툴 설정 탭에서 고름): 초기 세팅 담당 · main 편집 · PR 병합
    s.setdefault("db", {}).setdefault("mode", None)       # cloud | local — 체크리스트 드롭다운으로 고른다
    if not s.get("roles"):
        s["roles"] = [{"id": r} for r in PRESETS.get(s["type"], PRESETS["web-service"])]
    for r in s["roles"]:
        if r["id"] == "ui" and s["type"] == "mobile-app":
            r.setdefault("label", "디자인·앱")
        r.setdefault("label", ROLE_LABEL.get(r["id"], r["id"]))
        r.setdefault("desc", ROLE_DESC.get(r["id"], ""))
        r.setdefault("tools", TOOLS_BY_ROLE.get(r["id"], ["api.tester"]))
    role_ids = {r["id"] for r in s["roles"]}
    # 팀원 역할: 디자인·프론트가 합쳐졌으면 design/frontend/app → ui
    for m in s.get("members", []):
        rs = [("ui" if x in ("design", "frontend", "app") and "ui" in role_ids and x not in role_ids else x) for x in m.get("roles", [])]
        m["roles"] = [x for x in dict.fromkeys(rs) if x in role_ids]
    st = s.setdefault("stack", {})
    st.setdefault("backend", "fastapi")
    st.setdefault("db", "postgres")
    st.setdefault("frontend", STACK_DEFAULT.get(s["type"], "web-vanilla"))
    if st["frontend"] in FIXED_STACK and not s.get("allow_js_frameworks"):
        print(f"참고: 화면 스택 {st['frontend']} → {FIXED_STACK[st['frontend']]} (기본 고정 스택: HTML·JS)", file=sys.stderr)
        st["frontend"] = FIXED_STACK[st["frontend"]]
        st.pop("frontend_dir", None)
    if st["frontend"] not in STACK_DIR:
        raise SystemExit(f"stack.frontend '{st['frontend']}'는 지원하지 않아요: {', '.join(STACK_DIR)}")
    front_dir = STACK_DIR[st["frontend"]]
    st.setdefault("frontend_dir", front_dir)
    # 포트: 다른 프로젝트(예: 1팀편집툴 8000)와 겹치면 project.json ports만 바꾸면 된다
    ports = s.setdefault("ports", {})
    ports.setdefault("console", 8100)
    ports.setdefault("service", 8000)
    ports.setdefault("frontend", STACK_PORT[st["frontend"]])
    urls = s.setdefault("urls", {})
    urls.setdefault("service", f"http://localhost:{ports['service']}")
    urls.setdefault("app" if front_dir == "app" else "frontend", f"http://localhost:{ports['frontend']}")
    urls.setdefault("deploy", "")   # 배포 주소 (Render 등). 적으면 체크리스트가 확인
    d = s.setdefault("design", {})
    d.setdefault("tokens_file", "app/theme.json" if st["frontend"] == "mobile-expo" else f"{front_dir}/tokens.css")
    d.setdefault("colors", {"primary": "#3b5bdb", "bg": "#ffffff", "text": "#16181d", "muted": "#646b78", "accent": "#f76707"})
    d.setdefault("font", "Pretendard, 'Apple SD Gothic Neo', 'Malgun Gothic', system-ui, sans-serif")
    s.setdefault("screens", [{"id": "home", "name": "홈", "route": "/", "desc": "첫 화면"}])
    for sc in s["screens"]:
        sc.setdefault("route", "/" if sc["id"] == "home" else f"/{sc['id']}")
    s.setdefault("api", [])
    for a in s["api"]:
        a.setdefault("method", "GET")
        a.setdefault("role", "backend" if "backend" in role_ids else s["roles"][0]["id"])
        a.setdefault("fields", [])
    has_ai = s["type"] == "ai-service" or "ai" in role_ids or bool(s.get("ai"))
    if has_ai:
        ai = s.setdefault("ai", {})
        if not ai.get("endpoint"):
            if not any(a["id"] == "chat" for a in s["api"]):
                s["api"].append({"id": "chat", "method": "POST", "path": "/api/chat", "role": "ai" if "ai" in role_ids else "backend",
                                 "desc": "사용자 메시지 → AI 답", "body": {"message": "안녕"},
                                 "fields": [["reply", "str", True, "AI 답"]]})
            ai["endpoint"] = "chat"
        ai.setdefault("input_field", "message")
        ai.setdefault("answer_field", "reply")
        ai.setdefault("prompt_dir", "ai/prompts")
        ai.setdefault("eval_file", "ai/evals.json")
        ai.setdefault("rules", ["계산은 코드로, AI에는 계산된 값만 넘긴다", "데이터에 없는 내용은 지어내지 않게 한다",
                                "의료·법률·투자처럼 위험한 조언은 하지 않고 전문가 안내로 돌린다", "개인정보를 프롬프트·로그에 남기지 않는다"])
    db = s.setdefault("db", {})
    db.setdefault("tables", [])
    ev = s.setdefault("event", {})
    ev.setdefault("name", "해커톤")
    ev.setdefault("milestones", [])
    s.setdefault("members", [])
    s.setdefault("rules", [])
    s.setdefault("plan", {})
    s.setdefault("demo", {"minutes": 5, "steps": [], "backup": "시연 영상을 미리 녹화해 두고, 인터넷이 끊기면 영상으로 대신한다"})
    s.setdefault("env_optional", [])
    # 편집툴 종류: 대시보드형은 1팀편집툴(assets/templates/dashboard-team1), 나머지는 표준 편집툴(assets/console)
    s.setdefault("console", "team1" if s["type"] == "data-dashboard" else "standard")
    if s["console"] == "team1" and not s.get("datasets") and db["tables"]:
        seen = []
        for t in db["tables"]:
            pre = t["name"].split("_")[0] + "_"
            if pre not in [x[0] for x in seen]:
                seen.append([pre, t.get("desc") or pre.rstrip("_")])
        s["datasets"] = seen
    if has_ai:
        for k in ("AI_API_KEY", "AI_BASE_URL", "AI_MODEL", "AI_PROVIDER", "AI_RATE_PER_MIN", "AI_DAILY_LIMIT"):
            if k not in s["env_optional"]:
                s["env_optional"].append(k)  # 키가 없으면 mock으로 돈다 → 첫날엔 비어 있어도 됨
    return s


# ------------------------------------------------------------------ 체크리스트 자동 생성
def build_checklist(s: dict) -> list[dict]:
    role_ids = [r["id"] for r in s["roles"]]
    has = lambda r: r in role_ids
    pick = lambda *rs: next((r for r in rs if has(r)), role_ids[0])
    front_role = pick("ui", "frontend", "app")
    design_role = pick("design", "ui", "frontend", "app")
    front_dir = s["stack"]["frontend_dir"]
    ai = s.get("ai") or {}
    items: list[dict] = []

    def add(**kw):
        kw.setdefault("stage", "완성")
        items.append(kw)

    # 초기 세팅 (GitHub·서버 담당) -------------------------------------------
    for it in setup_items(s, pick):
        items.append(it)

    # 준비 --------------------------------------------------------
    add(id="setup-roles", role=pick("plan"), stage="준비", title="역할·담당 정하고 편집툴 프로필 연결",
        check="manual", explain="설정 탭에서 각자 역할을 체크하고 GitHub 아이디를 연결해요. 그러면 체크리스트 담당과 PR이 사람별로 이어져요.",
        todo=["모두 편집툴에 접속해 작업자 고르기", "설정 탭에서 역할 체크", "GitHub 아이디 연결", "체크리스트 '준비' 항목 담당 정하기"])
    add(id="setup-contract", role=pick("backend"), stage="준비", title="연결 약속(API) 확정",
        check="manual",
        explain="화면과 백엔드가 주고받을 API 주소와 JSON 모양을 먼저 정해요. 정해지면 스텁(mock)이 그 모양대로 바로 응답해서 프론트가 기다리지 않아도 돼요.",
        todo=["백엔드 탭 '연결 약속(API)'에서 목록 같이 보기", "빠진 API·칸은 project.json api에 추가 (PR)", "프론트·백엔드 담당이 둘 다 OK"],
        prompt="project.json의 api 목록과 screens를 보고, 화면에 필요한데 빠진 API나 응답 칸이 있는지 표로 정리해 줘. "
               "추가가 필요하면 project.json api 항목 모양(fields: [경로, 자료형, 필수, 설명])으로 제안만 하고 파일은 고치지 마.")
    # 기획 (팀 작업 시트 미션 5·6 순서)
    if has("plan"):
        add(id="plan-req", role="plan", stage="준비", title="요구사항정의서 (MoSCoW)", check="spec:requirements",
            explain="기획 탭 '요구사항·기능정의서'. 사용자·비즈니스 스토리 → 기능·비기능 요구사항, Must는 시연에 꼭 필요한 것만. 엑셀(팀 작업 시트) 가져오기 가능.",
            todo=["사용자 스토리 (C-)", "기능 요구사항 (R-) · 비기능 (N-)", "MoSCoW 합의 (갈리면 RICE)"])
        add(id="plan-features", role="plan", stage="준비", title="기능정의서 (Must 기능 모두)", check="spec:features",
            explain="Must 기능 요구사항마다 기능(F-) 줄. 정책은 숫자·조건으로, AI 기능은 실패 시 대안까지.", todo=["'Must로 기능 초안' 누르기", "정책·예외 채우기", "AI 기능 명세"])
        add(id="plan-ia", role="plan", stage="준비", title="IA (탭바 → 메뉴 구조 → 화면 ID)", check="spec:ia",
            explain="기획 탭 'IA'. 탭바와 메뉴 구조를 정하고 화면마다 관련 기능(F-)을 적어요. 'IA를 화면에 반영'으로 화면 파일·체크리스트가 생겨요.",
            todo=["하단 탭바 (가운데 강조 여부)", "탭별 2·3 depth와 화면 ID", "화면마다 관련 기능", "'IA를 화면에 반영'"])
        add(id="plan-flow", role="plan", stage="준비", title="핵심 플로우 (화면 순서 · AI 실패 경로)", check="spec:flow",
            explain="사용자가 가장 많이 가는 길. 시연 순서의 뼈대가 돼요.")
    if has("design") or has("ui"):
        add(id="setup-tokens", role=design_role, stage="준비", title="디자인 토큰(색·글꼴·간격) 정하기",
            check=f"edited:{s['design']['tokens_file']}", explain="디자인 탭 '디자인 토큰'에서 고치면 화면 코드가 바로 그 값을 써요.",
            todo=["주 색·배경·글자 색 정하기", "글꼴 정하기", "디자인 토큰 저장 → 깃허브 탭에서 기록·업로드"])
    for t in s["db"]["tables"]:
        add(id=f"db-{t['name']}", role=t.get("owner_role") or pick("backend", "data"), stage="준비", title=f"표 만들기: {t['name']}",
            check=[f"file:db/schema/{t['name']}.sql", f"table:{t['name']}"], branch=f"feat/db-{slug(t['name'])}",
            explain=t.get("desc", ""), todo=[{"text": f"db/schema/{t['name']}.sql 확인", "check": f"file:db/schema/{t['name']}.sql"},
                                            {"text": f"python -m backend.db_init 로 표 만들기", "check": f"table:{t['name']}"}])

    # 첫 연결 -----------------------------------------------------
    for a in s["api"]:
        add(id=f"api-{a['id']}", role=a["role"], stage="첫 연결", title=f"API {a['method']} {a['path']} 응답 (mock 가능)",
            check=[f"route:{a['method'].upper()} {a['path']}", f"api:{a['id']}"], branch=f"feat/{slug(a['id'])}-api",
            explain="스텁이 이미 약속 모양의 가짜 데이터를 돌려줘요. 서비스 백엔드만 켜면 끝나는 항목이에요.")
    add(id="front-first", role=front_role, stage="첫 연결", title="첫 화면에서 API 불러와 보이기",
        check=[f"url:{'app' if front_dir == 'app' else 'frontend'}", f"file:{front_dir}"],
        explain="스택 뼈대가 화면마다 계약 API를 불러서 보여 줘요. 개발 서버를 켜고 '미리보기'에서 데이터가 보이면 끝이에요.",
        todo=["README '화면 실행' 명령으로 개발 서버 켜기", "편집툴 미리보기에서 홈 화면 확인", "mock 데이터가 화면에 보이는지 확인"])
    if ai:
        real = f"real:{ai['endpoint']}"
        common_tail = ["서비스 백엔드 다시 켜기", {"text": "AI 탭 'AI 시험'에서 mock 표시가 사라졌는지 확인", "check": real}]
        add(id="ai-first", role=pick("ai", "backend"), stage="첫 연결", title="AI 첫 답 받기 (mock 말고 진짜)",
            check=["env:AI_API_KEY", real], branch="feat/ai",
            explain="키가 없으면 서비스가 mock 답을 줘요. .env에 AI 키를 넣고 서비스 백엔드를 다시 켜면 진짜 답이 와요.",
            choice=choice(s, "ai-first", "AI 제공처", [
                opt("openai", "OpenAI 호환 (OpenAI·Groq·로컬 서버 등)", explain="/chat/completions 형식. 제공처 문서에서 주소·모델 이름 확인",
                    todo=[{"text": ".env: AI_PROVIDER=openai, AI_BASE_URL(제공처 주소), AI_API_KEY, AI_MODEL", "check": "env:AI_API_KEY"}, *common_tail]),
                opt("anthropic", "Anthropic (Claude)", explain="AI_PROVIDER=anthropic. 키는 console.anthropic.com에서. 모델 이름은 문서에서 확인",
                    todo=[{"text": ".env: AI_PROVIDER=anthropic, AI_API_KEY, AI_MODEL", "check": "env:AI_API_KEY"}, *common_tail]),
                opt("event", "대회·강의 제공 서버", explain="주최 측이 준 주소·키를 씀. 대부분 OpenAI 호환 형식 (안내문 확인)",
                    todo=[{"text": ".env: AI_PROVIDER=openai, AI_BASE_URL=주최 측 주소, AI_API_KEY, AI_MODEL", "check": "env:AI_API_KEY"}, *common_tail]),
            ], default=(ai.get("provider") if ai.get("provider") in ("openai", "anthropic", "event") else None),
               why="기획안 ai.provider" if ai.get("provider") else ""))

    # 완성 --------------------------------------------------------
    for a in s["api"]:
        if ai and a["id"] == ai.get("endpoint"):
            continue
        add(id=f"real-{a['id']}", role=a["role"], stage="완성", title=f"API {a['id']} 진짜 데이터로 바꾸기",
            check=[f"real:{a['id']}"], branch=f"feat/{slug(a['id'])}-api",
            explain=f"backend/routes/{py_func_name(a['id'])}.py에서 mock()을 지우고 DB나 계산 결과를 돌려주면 끝나요. 응답 모양은 약속 그대로예요.",
            prompt=f"backend/routes/{py_func_name(a['id'])}.py의 '{a['id']}' 엔드포인트({a['method']} {a['path']})를 진짜 구현으로 바꿔 줘. 다른 API 파일은 건드리지 마.\n"
                   f"- 응답 JSON 모양은 project.json api의 id='{a['id']}' fields와 똑같이 (칸 이름·자료형 바꾸지 않기)\n"
                   f"- 데이터는 backend/db.py의 connect()로 PostgreSQL에서 읽기. 필요한 표가 없으면 db/schema/에 SQL부터 제안\n"
                   f"- 다 되면 mock 표시(X-Mock 머리글)가 나가지 않게 mock() 호출을 지우기\n"
                   f"- 끝나면 python scripts/check.py 를 돌려서 이 API가 통과하는지 확인해 줘")
    for sc in s["screens"]:
        add(id=f"screen-{sc['id']}", role=front_role, stage="완성", title=f"화면 완성: {sc['name']}", check="manual",
            feature=sc.get("feature"), explain=sc.get("desc", ""),
            todo=["시안대로 배치", "API 데이터 연결 (로딩·빈 값·오류 표시 포함)", "휴대폰 크기에서 확인", "디자인 담당 확인"],
            prompt=f"{front_dir}/의 '{sc['name']}' 화면({sc.get('route', '')})을 완성해 줘. 설명: {sc.get('desc', '')}\n"
                   f"- 쓰는 API: {', '.join(sc.get('apis', [])) or '(project.json api 참고)'} — 응답 모양은 project.json api fields 그대로\n"
                   f"- 색·글꼴은 디자인 토큰({s['design']['tokens_file']}) 변수만 쓰기\n- 로딩 중, 데이터 없음, 오류 상태를 각각 보여 주기")
    for f in (s.get("plan") or {}).get("features", []):
        if f.get("priority") == "must":
            add(id=f"feat-{f.get('id', slug(f['name']))}", role=pick("plan"), stage="완성", title=f"필수 기능 동작 확인: {f['name']}",
                check="manual", feature=f.get("id"), explain=f.get("desc", ""),
                todo=["시연 순서대로 처음부터 끝까지 눌러 보기", "막히는 곳은 담당 역할 체크리스트에 할 일 추가"])
    if ai:
        add(id="ai-prompt", role=pick("ai", "backend"), stage="완성", title="시스템 프롬프트 다듬기",
            check=[f"edited:{ai['prompt_dir']}/system.md"], explain="AI 탭 '프롬프트'에서 고치고 'AI 시험'으로 바로 확인해요.",
            todo=["역할·말투·금지 사항 정하기", "답 모양(길이, 목록 여부) 정하기", "위험한 질문에 어떻게 답할지 정하기"])
        add(id="ai-evals", role=pick("ai", "backend"), stage="완성", title="AI 평가 세트 10개 이상, 80% 넘게 통과",
            check=f"evals:10", explain="프롬프트를 바꿀 때마다 '전부 돌리기'로 나빠지지 않았는지 봐요.",
            todo=["대표 질문 5개", "곤란한 질문(범위 밖·위험) 3개", "엉뚱한 입력 2개", "전부 돌려서 80% 넘기기"])

    # 발표 --------------------------------------------------------
    if has("design") or has("ui"):
        add(id="design-figma", role=design_role, stage="준비", title="피그마 시안 링크 등록", check="manual",
            explain="디자인 탭 '피그마·링크'에 프로토타입·파일 링크를, '화면 목록'에 화면별 링크를 넣어요. 링크만 저장해서 용량을 거의 안 써요.",
            todo=["피그마 공유 설정: 링크가 있는 사람 보기 가능", "프로토타입 링크 등록", "화면마다 시안 링크·메모 넣기"])
        add(id="design-assets", role=design_role, stage="완성", title="버튼·아이콘 이미지 올리기", check="manual",
            explain="디자인 탭 '버튼·이미지'에서 화면별로 올리면 화면 폴더 assets/ui/에 파일로 들어가 AI가 바로 써요. 파일당 2MB까지.",
            todo=["피그마에서 버튼·아이콘 내보내기 (PNG 2x 또는 SVG)", "화면별로 올리기 (이름: start-button처럼 영문)", "상태(기본·눌림·비활성) 표시"])
    add(id="components-done", role=design_role, stage="완성", title="공통 컴포넌트 코드로 만들기", check="components:0",
        explain="디자인·프론트 탭 '컴포넌트'. 이미지·피그마 링크를 근거로 AI 명령을 만들어 코드 컴포넌트로. 코드 파일이 생기면 자동 완료.",
        todo=["버튼·이미지 올리고 '→ 컴포넌트로'", "'안 만든 것 전부 AI 명령' → AI 코딩 도구", "components.html에서 상태별 확인"])
    add(id="copy-final", role=pick("plan", "design", "ui"), stage="완성", title="화면 문구 확정", check=f"edited:{front_dir}/copy",
        explain="디자인 탭 '화면 문구'에서 고치면 코드 없이 글이 바뀌어요.", todo=["화면마다 제목·버튼·안내 문구 채우기", "맞춤법·말투 통일"])
    add(id="feedback-zero", role=pick("design", "ui", "plan"), stage="완성", title="화면 피드백 모두 처리", check="feedback:0",
        explain="미리보기의 '피드백 모드'로 꽂은 핀이 모두 '처리'가 되면 완료. '화면 피드백'에서 AI 수정 명령을 복사할 수 있어요.")
    add(id="lint-tokens", role=pick("ui", "design", "frontend", "app"), stage="완성", title="디자인 토큰 밖 색 없애기", check="lint:tokens",
        explain="화면 코드에 #색을 직접 쓰지 않고 토큰 변수만 쓰면 완료 (색을 한 곳에서 바꿀 수 있어요).")
    add(id="check-strict", role=pick("backend"), stage="발표", title="자동 검사 통과 (mock 없이)", check="manual",
        explain="python scripts/check.py --strict 가 통과하면 API가 모두 진짜 데이터로 약속을 지키는 상태예요.",
        todo=["python scripts/check.py --strict 실행", "실패한 API는 담당에게 (통합 명령에도 포함)"])
    add(id="deploy-snapshot", role=pick("plan"), stage="발표", title="공유본 스냅샷을 main에 올리기", check="snapshot",
        explain="기획·디자인·문구·버튼 이미지 최신본(공유 DB)이 GitHub main과 같으면 완료. 배포는 main 코드로 되므로 배포 전에 꼭.",
        todo=["깃허브 탭 '공유본 스냅샷 기록'", "업로드 → PR → main 병합"])
    add(id="deploy-url", role=pick("backend"), stage="발표", title="심사용 주소 준비", check="url:deploy",
        explain="심사위원이 직접 써 보게 할 주소를 정해요.",
        choice=choice(s, "deploy-url", "심사용 주소", [
            opt("render", "Render 배포 (고정 주소)", check="url:deploy",
                explain="README '배포' 순서대로. 무료는 15분 쉬면 잠들어서 심사 직전에 한 번 열어 깨워요.",
                todo=["시연용 DB 따로 만들고 표 만들기", "render.yaml로 배포 · 환경변수 입력", "project.json urls.deploy에 주소 적기", "심사 직전에 한 번 열어 깨우기"]),
            opt("tunnel", "공유 링크 (발표 노트북 + 터널)", check="manual",
                explain="발표 노트북에서 서비스를 켜고 cloudflared 임시 주소를 나눠 줘요. 끄면 주소도 사라져요.",
                todo=["발표 노트북에서 서비스 켜기", "cloudflared tunnel --url http://localhost:<서비스 포트>", "AI 호출 제한 켜 두기", "주소를 심사 안내에 붙이기"]),
            opt("laptop", "발표 노트북에서만 시연", check="manual",
                explain="심사위원이 직접 쓰지 않으면 가장 안정적이에요. 와이파이가 끊겨도 되게 백업 영상을 준비해요.",
                todo=["발표 노트북에서 서비스·화면 켜기", "시연 백업 영상 녹화"]),
        ], default=(s.get("choices", {}).get("deploy-url") or {}).get("default")))
    add(id="demo-script", role=pick("plan"), stage="발표", title="시연 순서 정하고 리허설 2번", check="manual",
        explain="기획 탭 '시연 준비'에서 순서를 체크하며 타이머로 리허설해요.",
        todo=["project.json demo.steps에 순서 적기", "리허설 1번", "리허설 2번 (시간 안에)"])
    add(id="demo-backup", role=pick("plan"), stage="발표", title="시연 백업 영상 녹화", check="manual",
        explain="와이파이·AI 서버가 시연 때 멈출 수 있어요. 잘 되는 순간을 영상으로 남겨 둬요.")
    add(id="demo-readme", role=pick("backend"), stage="발표", title="README 실행 방법 최신화", check="text:README.md|## 실행",
        explain="심사위원이나 다른 사람이 따라 해서 켤 수 있어야 해요.")
    add(id="demo-slides", role=pick("plan"), stage="발표", title="발표 자료 (문제 → 해결 → 시연 → 결정 근거)", check="manual",
        explain="'결정 기록'을 docs/decisions.md로 내보내면 '왜 이렇게 만들었나'의 근거가 돼요.")

    # 기획안에서 직접 적은 항목 (같은 id면 기획안 쪽이 이긴다)
    custom = {c["id"]: c for c in s.get("checklist_extra", [])}
    out = [custom.pop(i["id"], i) for i in items]
    for c in custom.values():
        c.setdefault("stage", "완성")
        c.setdefault("check", "manual")
        out.append(c)
    return out


# ------------------------------------------------------------------ 드롭다운(선택지) 항목
def opt(oid: str, label: str, **over) -> dict:
    """선택지 하나. explain·todo·check·prompt·actions를 고르면 그 항목 내용이 이걸로 바뀐다."""
    return {"id": oid, "label": label, **over}


def choice(s: dict, item_id: str, label: str, options: list[dict], default=None, why: str = "", affects: str | None = None) -> dict:
    """기획안에서 읽은 기본값(project.json choices)이 있으면 그걸, 없으면 '선택 필요'. 이미 고른 값(selected)은 다시 만들어도 유지."""
    given = (s.get("choices") or {}).get(item_id) or {}
    prev = next((c.get("choice", {}).get("selected") for c in (s.get("_prev_checklist") or []) if c.get("id") == item_id), None)
    d = given.get("default", default)
    out = {"label": label, "options": options, "default": d if any(o["id"] == d for o in options) else None,
           "why": given.get("why", why)}
    if prev and any(o["id"] == prev for o in options):
        out["selected"] = prev
    if affects:
        out["affects"] = affects
    return out


TYPE_LABEL = {"ai-service": "AI 서비스", "mobile-app": "모바일 앱 (PWA)", "web-service": "웹 서비스", "data-dashboard": "데이터 대시보드"}


def setup_items(s: dict, pick) -> list[dict]:
    """초기 세팅: 유형 → main 기본 폴더·파일 → DB 연동 → GitHub 연동 → VS Code 연동 → 팀 공유. 담당은 GitHub·서버 담당(lead)."""
    lead = s.get("lead")
    role = pick("plan")
    P = s["ports"]
    d = s["stack"]["frontend_dir"]
    base = dict(role=role, stage="초기 세팅", owner_default=lead)
    out = []
    type_opts = [opt(t, TYPE_LABEL[t], explain={"ai-service": "기획 / 디자인·프론트 / 백엔드 / AI 탭. ai/ 프롬프트·평가 세트 포함",
                                                 "mobile-app": "기획 / 디자인·앱 / 백엔드 탭. 휴대폰용 화면(PWA, 하단 탭바)",
                                                 "web-service": "기획 / 디자인·프론트 / 백엔드 탭. 웹 화면(상단 메뉴)",
                                                 "data-dashboard": "1팀편집툴 원본 구성 (데이터·지표·대시보드). 바꾸려면 스킬로 다시 만들어요"}[t])
                 for t in ("ai-service", "mobile-app", "web-service", "data-dashboard")]
    given = (s.get("choices") or {}).get("setup-type") or {}
    out.append(dict(base, id="setup-type", title="프로젝트 유형 확인", check="choice:setup-type",
                    explain="기획안을 보고 고른 유형이에요. 다르면 드롭다운에서 바꾸면 역할 탭·기본 파일·체크리스트가 그 유형으로 바뀌어요 (사람이 고친 파일은 그대로).",
                    choice=choice(s, "setup-type", "프로젝트 유형", type_opts,
                                  default=None if s.get("_starter") else s["type"],
                                  why=given.get("why") or ("" if s.get("_starter") else "기획안 유형"), affects="type")))
    core = ["project.json", "CLAUDE.md", "README.md", ".env.example", ".gitignore", "requirements.txt", "start.bat",
            "backend/main.py", f"{d}/index.html", "scripts/setup.py", "scripts/check.py", ".vscode/settings.json"]
    out.append(dict(base, id="setup-files", title="main 기본 폴더·파일 만들기", check=[f"file:{x}" for x in core],
                    explain="이 유형의 기본 폴더·파일(서비스·화면·문서·검사·VS Code 설정)이 있으면 완료. 빠진 게 있으면 버튼으로 다시 만들어요 (있는 파일은 그대로).",
                    actions=["files-make"]))
    cloud_todo = ["supabase.com → New project (무료) → DB 비밀번호 정하기",
                  "Connect → Session pooler 주소 복사 (행사장·학교 와이파이는 IPv4라 이것)",
                  {"text": "아래 [DB 주소 넣기]에 붙여 넣기 → [연결 확인]", "check": "db:ok"},
                  {"text": "[표 만들기] (서비스 표 + 편집툴 표)", "check": "db:tables"},
                  "팀원에게 DB 주소를 비공개로 전달 (단톡 공지·깃허브 금지)"]
    out.append(dict(base, id="setup-db", title="DB 연동 (PostgreSQL)", check=["env:DATABASE_URL", "db:ok", "db:tables"],
                    actions=["db-url", "db-check", "db-init"],
                    choice=choice(s, "setup-db", "DB 위치", [
                        opt("supabase", "Supabase (클라우드, 추천)", todo=cloud_todo,
                            explain="팀원 노트북이 각자 인터넷으로 같은 DB에 붙어요. 와이파이 구조와 상관없음. 무료 프로젝트는 1주일 안 쓰면 잠들어요 (전날 Resume).",
                            prompt="README '처음 한 번'을 보고 Supabase 공유 DB를 만드는 과정을 한 단계씩 같이 해 줘. DB 주소·비밀번호는 출력하거나 파일에 쓰지 말고, "
                                   "편집툴 [DB 주소 넣기]에 내가 직접 넣게 안내만 해 줘."),
                        opt("docker", "GitHub·서버 담당 노트북 Docker PostgreSQL",
                            explain="인터넷 없이도 됨. 팀원은 GitHub·서버 담당 노트북 IP로 접속 → 같은 와이파이에서 서로 보여야 해요 (안 되면 Tailscale).",
                            todo=["Docker Desktop 설치", "docker run -d --name hackdb -e POSTGRES_PASSWORD=<비밀번호> -p 5432:5432 postgres:16",
                                  {"text": "[DB 주소 넣기]: postgresql://postgres:<비밀번호>@localhost:5432/postgres → [연결 확인]", "check": "db:ok"},
                                  {"text": "[표 만들기]", "check": "db:tables"},
                                  "팀원용 주소는 localhost 대신 GitHub·서버 담당 노트북 IP (방화벽에서 5432 허용)"],
                            prompt="이 Windows 노트북에 Docker로 PostgreSQL 16을 띄우고 같은 와이파이의 팀원이 접속하게 하는 과정을 단계별로 같이 해 줘. 비밀번호는 출력하지 마."),
                        opt("install", "GitHub·서버 담당 노트북 설치형 PostgreSQL",
                            explain="postgresql.org 설치 프로그램. 팀원 접속은 listen_addresses·pg_hba.conf 설정이 필요해요.",
                            todo=["postgresql.org에서 설치 (비밀번호 기억)", "pgAdmin에서 DB 만들기",
                                  {"text": "[DB 주소 넣기] → [연결 확인]", "check": "db:ok"}, {"text": "[표 만들기]", "check": "db:tables"},
                                  "팀원 접속: postgresql.conf listen_addresses='*', pg_hba.conf에 팀 대역 추가, 방화벽 5432"]),
                        opt("other", "다른 클라우드 (Neon·Google Cloud SQL 등)",
                            explain="제공처 화면에서 PostgreSQL 접속 주소(postgresql://…)를 받아 넣어요. 공인 IP 허용 목록이 있으면 팀원 IP를 넣어야 할 수 있어요.",
                            todo=["제공처에서 PostgreSQL DB 만들기", {"text": "[DB 주소 넣기] → [연결 확인]", "check": "db:ok"},
                                  {"text": "[표 만들기]", "check": "db:tables"}, "팀원에게 주소를 비공개로 전달"]),
                    ], default={"cloud": "supabase", "local": "docker"}.get((s.get("db") or {}).get("mode")),
                       why="기획안 db.mode" if (s.get("db") or {}).get("mode") else "")))
    gh_tail = [{"text": "[main에 첫 기록·업로드]", "check": "git:origin-main"}, {"text": "[main 보호 켜기] (PR·검사 필수)", "check": "git:protected"},
               "[팀원 초대]는 '팀 공유' 항목에서"]
    out.append(dict(base, id="setup-github", title="GitHub 연동 · main 첫 업로드", check=["git:origin", "git:origin-main"],
                    actions=["gh-status", "repo-create", "repo-connect", "first-push", "protect"],
                    explain="저장소를 만들고 기본 폴더·파일을 main에 한 번 올려요. 그다음부터 main에는 직접 올리지 않고 PR로만 합쳐요.",
                    choice=choice(s, "setup-github", "저장소", [
                        opt("personal", "새 저장소 (내 계정)", actions=["gh-status", "repo-create", "first-push", "protect"], todo=["GitHub CLI 설치 후 터미널에서 gh auth login", "[GitHub 로그인 확인]",
                                                                  {"text": "[비공개 저장소 만들기]", "check": "git:origin"}, *gh_tail],
                            explain="무료 개인 계정의 비공개 저장소는 main 보호 규칙이 안 될 수 있어요 (그래도 편집툴이 main 직접 기록을 막아요)."),
                        opt("org", "새 저장소 (조직 Organization)", actions=["gh-status", "repo-create", "first-push", "protect"], todo=["조직에서 저장소를 만들 권한 확인", "gh auth login", "[GitHub 로그인 확인]",
                                                                         {"text": "[비공개 저장소 만들기] (조직 이름 입력)", "check": "git:origin"}, *gh_tail]),
                        opt("existing", "이미 있는 저장소 연결", actions=["gh-status", "repo-connect", "first-push", "protect"], todo=["저장소 주소 복사 (https://github.com/…)",
                                                                     {"text": "[저장소 주소 연결]", "check": "git:origin"}, *gh_tail],
                            explain="비어 있는 저장소면 첫 업로드, 이미 기록이 있으면 첫 업로드 대신 '최신 main 받기'로 맞춰요."),
                    ], default=(s.get("choices", {}).get("setup-github") or {}).get("default"))))
    out.append(dict(base, id="setup-vscode", title="VS Code 연동", check=["file:.vscode/settings.json", "vscode:claude"],
                    actions=["vscode-open"],
                    explain="VS Code에 Python·Claude Code 확장을 설치하고 이 폴더를 열어요. 편집툴의 'Claude Code에 붙여넣기'가 이 VS Code로 명령을 넣어요.",
                    todo=["VS Code 설치", "확장: Python, Claude Code (폴더를 열면 추천 확장으로 떠요)", "[VS Code로 열기] → 오른쪽 아래 'venv' Python 선택",
                          {"text": "Claude Code 확장 로그인", "check": "vscode:claude"}]))
    out.append(dict(base, id="setup-share", title="팀 공유 · 팀원 합류", check=["git:origin-main", "team:online"],
                    actions=["share-text", "invite"],
                    explain="main에 기본 폴더·파일이 올라간 뒤에 공유해야 팀원이 바로 같은 상태로 시작해요. DB 주소는 따로 비공개로.",
                    todo=["[안내 문구 복사] → 팀 채널에 붙이기", "[팀원 초대] (GitHub 아이디)", "DB 주소는 개인 메시지로",
                          {"text": "팀원이 clone → .env → start.bat → 머리글 '실시간' 초록", "check": "team:online"}]))
    return out


# ------------------------------------------------------------------ 파일 쓰기
MANIFEST = "tools/scaffold/manifest.json"


def _sha(b: bytes) -> str:
    return hashlib.sha256(b).hexdigest()


class Writer:
    """있는 파일은 그대로 둔다. 단, 스캐폴드가 만든 뒤 아무도 안 고친 파일(manifest의 해시와 같음)은 새 내용으로 바꾼다
    → 유형을 바꿔 다시 만들 때 사람이 고친 파일은 지키고 뼈대만 따라간다."""

    def __init__(self, root: str, force: bool, dry: bool = False):
        self.root, self.force, self.dry = root, force, dry
        self.made, self.kept, self.updated = [], [], []
        try:
            with open(os.path.join(root, MANIFEST), encoding="utf-8") as f:
                self.manifest = json.load(f)
        except (OSError, ValueError):
            self.manifest = {}

    def write(self, rel: str, text: str, overwrite: bool = False):
        p = os.path.join(self.root, rel)
        text = text.replace("\r\n", "\n")
        if rel.lower().endswith((".bat", ".cmd")):
            # Windows cmd는 LF 줄바꿈 + UTF-8 한글을 잘못 읽어요 → CRLF + ASCII만
            text = text.replace("\n", "\r\n")
            text.encode("ascii")
        data = text.encode("utf-8")
        if os.path.exists(p) and not (self.force or overwrite):
            with open(p, "rb") as f:
                cur = _sha(f.read())
            if cur == _sha(data):
                self.kept.append(rel)
                self.manifest[rel] = cur
                return
            if self.manifest.get(rel) != cur:          # 사람이 고친 파일 → 그대로
                self.kept.append(rel)
                return
            self.updated.append(rel)
        else:
            self.made.append(rel)
        self.manifest[rel] = _sha(data)
        if self.dry:
            return
        os.makedirs(os.path.dirname(p) or ".", exist_ok=True)
        with open(p, "wb") as f:
            f.write(data)

    def save_manifest(self):
        if self.dry:
            return
        p = os.path.join(self.root, MANIFEST)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8", newline="\n") as f:
            json.dump(dict(sorted(self.manifest.items())), f, ensure_ascii=False, indent=1)
            f.write("\n")


def mock_value(typ: str, name: str):
    t = (typ or "any").lower()
    base = name.split(".")[-1].replace("[]", "")
    if t == "int":
        return 3
    if t == "number":
        return 12.5
    if t == "bool":
        return True
    if t == "date":
        return "2026-12-20"
    if t == "datetime":
        return "2026-12-20T10:00:00+09:00"
    if t.startswith("list["):
        inner = t[5:-1]
        return [mock_value(inner, base), mock_value(inner, base)]
    if t == "list":
        return []
    if t == "dict":
        return {}
    return f"예시 {base}"


def build_mock(fields: list) -> dict:
    """[['items[]','list'],['items[].name','str'],['meta.total','int']] → 약속 모양의 예시 JSON."""
    root: dict = {}
    for f in sorted(fields, key=lambda f: f[0].count(".")):
        path, typ = f[0], (f[1] if len(f) > 1 else "any")
        parts = path.split(".")
        targets = [root]
        for i, p in enumerate(parts):
            last = i == len(parts) - 1
            many = p.endswith("[]")
            key = p[:-2] if many else p
            nxt = []
            for t in targets:
                if many:
                    if key not in t or not isinstance(t[key], list) or not t[key] or not isinstance(t[key][0], dict):
                        t[key] = [{}, {}] if not last else (mock_value(typ, key) if typ.startswith("list") else [{}, {}])
                    if not last:
                        nxt.extend(x for x in t[key] if isinstance(x, dict))
                else:
                    if last:
                        t.setdefault(key, mock_value(typ, path))
                    else:
                        if not isinstance(t.get(key), dict):
                            t[key] = {}
                        nxt.append(t[key])
            targets = nxt
    return root


def py_func_name(api_id: str) -> str:
    n = re.sub(r"\W+", "_", api_id).strip("_")
    return ("api_" + n) if not n or n[0].isdigit() else n


def gen_backend(s: dict, w: Writer):
    ai = s.get("ai") or {}
    team1 = s.get("console") == "team1"
    front_dir = s["stack"]["frontend_dir"]
    team1_mount = textwrap.dedent(f'''

        # ---- 1팀편집툴 (대시보드형 템플릿): /console 화면, /api/console API, /app 화면 미리보기, /design 시안
        from fastapi.responses import RedirectResponse  # noqa: E402
        from fastapi.staticfiles import StaticFiles  # noqa: E402

        from .console.router import router as console_router  # noqa: E402

        ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        app.include_router(console_router)


        @app.get("/console", include_in_schema=False)
        def console_root():
            return RedirectResponse("/console/")


        app.mount("/app", StaticFiles(directory=os.path.join(ROOT, "{front_dir}"), html=True), name="app")
        app.mount("/design", StaticFiles(directory=os.path.join(ROOT, "docs", "design")), name="design")
        app.mount("/console", StaticFiles(directory=os.path.join(os.path.dirname(__file__), "console", "static"), html=True), name="console")
        ''') if team1 else ""
    front_origins = [s["urls"].get("frontend") or s["urls"].get("app")]
    stack_f = s["stack"].get("frontend", "")
    static_dir = f"{front_dir}/dist" if stack_f == "web-react" else front_dir if stack_f in ("web-vanilla", "mobile-pwa") else ""
    serve_front = "" if team1 or not static_dir else textwrap.dedent(f'''

        # ---- 화면도 이 서버가 같이 내보낸다 → 배포·공유 링크가 주소 하나로 끝남 (API 경로가 먼저 잡히도록 맨 마지막)
        if os.environ.get("SERVE_FRONTEND", "1") == "1":
            from fastapi.staticfiles import StaticFiles  # noqa: E402

            _front = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "{static_dir}")
            if os.path.isdir(_front):
                app.mount("/", StaticFiles(directory=_front, html=True), name="front")
        ''')
    w.write("backend/__init__.py", "")
    w.write("backend/main.py", textwrap.dedent(f'''\
        """
        {s['title']} 서비스 백엔드. 저장소 루트에서:
            uvicorn backend.main:app --reload --host 0.0.0.0 --port {s['ports']['service']}
        /docs 에서 API를 하나씩 시험할 수 있어요. 연결 약속(API 모양)은 project.json의 api가 원본이에요.
        """
        import os

        from dotenv import load_dotenv
        from fastapi import FastAPI
        from fastapi.middleware.cors import CORSMiddleware

        load_dotenv()
        from .routes import router  # noqa: E402  (.env를 먼저 읽고 가져온다)

        app = FastAPI(title="{s['title']} API")
        # 화면 개발 서버(다른 포트)에서 부를 수 있게 허용. 팀원 노트북·휴대폰에서도 열도록 같은 와이파이 주소는 모두 허용
        app.add_middleware(
            CORSMiddleware,
            allow_origin_regex=os.environ.get("CORS_ORIGIN_REGEX", r"https?://(localhost|127\\.0\\.0\\.1|192\\.168\\.\\d+\\.\\d+|10\\.\\d+\\.\\d+\\.\\d+|172\\.\\d+\\.\\d+\\.\\d+)(:\\d+)?"),
            allow_methods=["*"],
            allow_headers=["*"],
            expose_headers=["X-Mock"],
        )
        app.include_router(router)


        @app.get("/api/health")
        def health():
            return {{"ok": True}}


        # AI 호출 제한(공개 주소로 열었을 때 비용 폭주 방지): .env의 AI_RATE_PER_MIN · AI_DAILY_LIMIT
        try:
            from . import ai_client  # noqa: E402

            @app.middleware("http")
            async def _who(request, call_next):
                fwd = request.headers.get("x-forwarded-for", "")
                ai_client.CLIENT.set((fwd.split(",")[0].strip() or (request.client.host if request.client else "")) or "?")
                return await call_next(request)

            @app.exception_handler(ai_client.AILimit)
            async def _ai_limit(_, e):
                from fastapi.responses import JSONResponse
                return JSONResponse({{"detail": str(e)}}, status_code=429)
        except ImportError:
            pass
        ''') + team1_mount + serve_front)
    w.write("backend/db.py", textwrap.dedent('''\
        """공유 PostgreSQL 접속. 주소는 .env의 DATABASE_URL에만 둔다 (코드·커밋에 쓰지 않기)."""
        import os

        import psycopg
        from psycopg.rows import dict_row


        def connect():
            url = os.environ.get("DATABASE_URL")
            if not url:
                raise RuntimeError(".env에 DATABASE_URL이 없어요")
            # prepare_threshold=None: Supabase·Neon 풀러(트랜잭션 모드)에서도 동작
            return psycopg.connect(url, row_factory=dict_row, connect_timeout=6, prepare_threshold=None)


        def fetch_all(sql: str, params=None) -> list[dict]:
            with connect() as c:
                return c.execute(sql, params).fetchall()
        '''))
    w.write("backend/db_init.py", textwrap.dedent('''\
        """db/schema/*.sql을 차례로 실행해서 표를 만든다 (CREATE TABLE IF NOT EXISTS라 여러 번 돌려도 안전).
            python -m backend.db_init
        """
        import glob
        import os

        from dotenv import load_dotenv

        load_dotenv()
        from .db import connect  # noqa: E402

        ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

        if __name__ == "__main__":
            files = sorted(glob.glob(os.path.join(ROOT, "db", "schema", "*.sql")) + glob.glob(os.path.join(ROOT, "data", "schema", "*.sql")))
            with connect() as c:
                for f in files:
                    with open(f, encoding="utf-8") as fh:
                        c.execute(fh.read())
                    print("실행:", os.path.relpath(f, ROOT))
            print(f"끝 ({len(files)}개 파일)")
        '''))
    # routes/: 계약 하나 = 파일 하나 (4명이 각자 AI로 고쳐도 같은 파일을 안 건드리게)
    w.write("backend/routes/__init__.py", textwrap.dedent('''\
        """
        API 모음. 이 폴더의 파일(언더바로 시작하지 않는 .py)마다 router 하나를 자동으로 붙인다.
        새 API = 새 파일. 이 파일은 고칠 일이 없다 (여기를 여러 명이 고치면 충돌이 남).
        """
        import importlib
        import pkgutil

        from fastapi import APIRouter

        router = APIRouter()
        for _m in sorted(pkgutil.iter_modules(__path__), key=lambda m: m.name):
            if not _m.name.startswith("_"):
                router.include_router(importlib.import_module(f"{__name__}.{_m.name}").router)
        '''))
    w.write("backend/routes/_mock.py", textwrap.dedent('''\
        """가짜 데이터(mock) 표시. mock 응답에는 X-Mock: 1 머리글이 붙어서 편집툴·검사가 '아직 가짜'로 본다."""
        from fastapi import Response


        def mock(response: Response, data):
            response.headers["X-Mock"] = "1"
            return data
        '''))
    for a in s["api"]:
        fn = py_func_name(a["id"])
        method = a["method"].lower()
        path_params = re.findall(r"\{(\w+)\}", a["path"])
        q_params = [k for k in (a.get("query") or {}) if k not in path_params]
        args = [f"{p}: str" for p in path_params] + [f"{q}: str | None = None" for q in q_params]
        if method in ("post", "put", "patch"):
            args.append("payload: dict = Body(default={})")
        args.append("response: Response = None")
        doc = (a.get("desc") or "").replace('"', "'")
        fields_doc = "\n".join(f"    {f[0]}: {f[1] if len(f) > 1 else 'any'}{' (필수)' if len(f) > 2 and f[2] else ''}" for f in a.get("fields", []))
        lines = ['"""', f"{a['method']} {a['path']} — {doc}", f"약속 id: {a['id']} (project.json api). 담당 역할: {a.get('role', '')}",
                 "응답 모양 (칸 이름·자료형을 바꾸려면 먼저 팀에 알리기):", fields_doc,
                 "진짜로 만들면 mock(...)을 지우고 실제 값을 돌려준다.", '"""',
                 "from fastapi import APIRouter, Body, Response  # noqa: F401", ""]
        is_ai = ai and a["id"] == ai.get("endpoint")
        lines += ["from .. import ai_client"] if is_ai else ["from ._mock import mock"]
        lines += ["", "router = APIRouter()", "", "", f'@router.{method}("{a["path"]}")', f"def {fn}({', '.join(args)}):"]
        if is_ai:
            inp = ai.get("input_field", "message")
            out = ai.get("answer_field", "reply")
            lines += [f'    message = str(payload.get("{inp}", "")).strip()',
                      f'    answer, is_mock = ai_client.chat(message, history=payload.get("history"))',
                      "    if is_mock:",
                      '        response.headers["X-Mock"] = "1"',
                      f'    return {{"{out}": answer}}']
        else:
            example = a.get("example") or build_mock(a.get("fields", []))
            lines += [f"    return mock(response, {example!r})"]
        w.write(f"backend/routes/{fn}.py", "\n".join(lines) + "\n")
    if ai:
        w.write("backend/ai_client.py", AI_CLIENT)
    # 스키마 SQL
    for t in s["db"]["tables"]:
        cols = ",\n".join(f"    {c[0]} {c[1]}" for c in t.get("columns", [])) or "    id BIGSERIAL PRIMARY KEY"
        w.write(f"{'data' if team1 else 'db'}/schema/{t['name']}.sql", f"-- {t.get('desc', t['name'])}\n-- 담당: {t.get('owner_role', 'backend')}\n"
                                               f"CREATE TABLE IF NOT EXISTS {t['name']} (\n{cols}\n);\n")
    if not s["db"]["tables"]:
        w.write(f"{'data' if team1 else 'db'}/schema/.gitkeep", "")


AI_CLIENT = '''"""
AI 호출. 키는 .env에만 둔다 (브라우저 코드에 넣지 않기). 키가 없으면 mock 답을 돌려준다 → 첫날에도 전체 흐름이 돈다.

.env
  AI_PROVIDER = openai (OpenAI 호환 /chat/completions 형식, 기본) | anthropic
  AI_BASE_URL = https://api.openai.com/v1   (OpenAI 호환 서버면 그 주소. 강의실·대회 제공 서버도 여기에)
  AI_API_KEY  = ...
  AI_MODEL    = 쓰는 모델 이름 (제공처 문서에서 확인)

프롬프트는 ai/prompts/system.md 를 읽는다 (편집툴 AI 탭에서 고침). {자리표시자}는 fill()로 채운다.
"""
import contextvars
import json
import os
import threading
import time
import urllib.error
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROMPT_DIR = os.path.join(ROOT, "ai", "prompts")
CLIENT = contextvars.ContextVar("ai_client_ip", default="?")   # main.py가 요청마다 넣어 줌


class AILimit(RuntimeError):
    """호출 제한을 넘음 → 429. 공개 주소로 열었을 때 AI 비용이 터지지 않게."""


_calls: dict[str, list[float]] = {}
_day = {"date": "", "n": 0}
_lock = threading.Lock()


def _check_limit() -> None:
    per_min = int(os.environ.get("AI_RATE_PER_MIN", "10") or 0)
    daily = int(os.environ.get("AI_DAILY_LIMIT", "300") or 0)
    now, who = time.time(), CLIENT.get()
    with _lock:
        today = time.strftime("%Y-%m-%d")
        if _day["date"] != today:
            _day.update(date=today, n=0)
        if daily and _day["n"] >= daily:
            raise AILimit("오늘 AI 사용량이 다 찼어요. 내일 다시 써 주세요")
        hist = [t for t in _calls.get(who, []) if now - t < 60]
        if per_min and len(hist) >= per_min:
            raise AILimit("잠깐만요, 너무 빨리 보내고 있어요. 1분 뒤에 다시 해 주세요")
        hist.append(now)
        _calls[who] = hist
        _day["n"] += 1


class _Safe(dict):
    def __missing__(self, key):
        return "{" + key + "}"


def load_prompt(name: str = "system.md", **values) -> str:
    with open(os.path.join(PROMPT_DIR, name), encoding="utf-8") as f:
        return f.read().format_map(_Safe(values))


def _post(url: str, headers: dict, body: dict, timeout: int = 60) -> dict:
    req = urllib.request.Request(url, data=json.dumps(body).encode("utf-8"), method="POST",
                                 headers={"Content-Type": "application/json", **headers})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"AI 서버 오류 {e.code}: {e.read().decode('utf-8', 'replace')[:300]}")


def chat(message: str, history: list | None = None, **values) -> tuple[str, bool]:
    """(답, mock 여부)."""
    key = os.environ.get("AI_API_KEY", "")
    system = load_prompt("system.md", **values)
    if not key:
        return f"(mock) '{message[:40]}'에 대한 예시 답이에요. .env에 AI_API_KEY를 넣으면 진짜 답이 와요.", True
    _check_limit()
    provider = os.environ.get("AI_PROVIDER", "openai").lower()
    model = os.environ.get("AI_MODEL", "")
    msgs = [m for m in (history or []) if isinstance(m, dict) and m.get("role") in ("user", "assistant")][-10:]
    msgs.append({"role": "user", "content": message})
    if provider == "anthropic":
        base = os.environ.get("AI_BASE_URL") or "https://api.anthropic.com/v1"
        data = _post(f"{base.rstrip('/')}/messages", {"x-api-key": key, "anthropic-version": "2023-06-01"},
                     {"model": model, "max_tokens": 1024, "system": system, "messages": msgs})
        return "".join(b.get("text", "") for b in data.get("content", []) if b.get("type") == "text"), False
    base = os.environ.get("AI_BASE_URL") or "https://api.openai.com/v1"
    data = _post(f"{base.rstrip('/')}/chat/completions", {"Authorization": f"Bearer {key}"},
                 {"model": model, "messages": [{"role": "system", "content": system}, *msgs]})
    return data["choices"][0]["message"]["content"], False
'''


# ------------------------------------------------------------------ 화면 뼈대
NEUTRALS = {"surface": "#f6f7f9", "line": "#e3e6eb", "border": "#d0d4da", "bubble": "#f1f3f5",
            "mock-bg": "#fff3bf", "mock-text": "#8a6d00"}


def tokens_css(s: dict) -> str:
    c = {**NEUTRALS, **s["design"]["colors"]}
    lines = [":root {"]
    for k, v in c.items():
        lines.append(f"  --color-{k}: {v};")
    lines += [f"  --font: {s['design']['font']};", "  --radius: 12px;", "  --space: 16px;", "}", ""]
    return "\n".join(lines)


def screens_js(s: dict) -> str:
    apis = {a["id"]: {"method": a["method"], "path": a["path"], "query": a.get("query", {}), "body": a.get("body")} for a in s["api"]}
    screens = [{"id": x["id"], "name": x["name"], "route": x["route"], "desc": x.get("desc", ""), "apis": x.get("apis", [])} for x in s["screens"]]
    return ("// 스캐폴드가 project.json에서 만든 화면·API 목록. 화면을 다 만들면 이 파일은 지워도 돼요.\n"
            f"export const SCREENS = {json.dumps(screens, ensure_ascii=False, indent=2)};\n"
            f"export const APIS = {json.dumps(apis, ensure_ascii=False, indent=2)};\n")


API_JS = """// 서비스 백엔드 부르기. 주소는 화면을 연 곳 기준으로 자동
//  - 배포 주소·공유 링크(https, 포트 없음)나 서비스 서버가 화면까지 내보낼 때(:__SVC__) → 같은 주소
//  - 화면 개발 서버·편집툴 미리보기에서 열면 → 같은 컴퓨터의 서비스 포트(:__SVC__)
const SAME_ORIGIN = location.port === "" || location.port === "__SVC__";
export const API_BASE = window.API_BASE ?? (SAME_ORIGIN ? "" : `${location.protocol}//${location.hostname}:__SVC__`);

export async function call(api, { query = {}, body } = {}) {
  let path = api.path;
  const q = { ...(api.query || {}), ...query };
  for (const k of Object.keys(q)) if (path.includes(`{${k}}`)) { path = path.replace(`{${k}}`, encodeURIComponent(q[k])); delete q[k]; }
  const qs = new URLSearchParams(Object.entries(q).filter(([, v]) => v !== "" && v != null)).toString();
  const res = await fetch(API_BASE + path + (qs ? "?" + qs : ""), {
    method: api.method,
    headers: { "Content-Type": "application/json" },
    body: ["POST", "PUT", "PATCH"].includes(api.method) ? JSON.stringify(body ?? api.body ?? {}) : undefined,
  });
  if (!res.ok) throw new Error(`API 오류 ${res.status}`);
  return { data: await res.json(), mock: res.headers.get("X-Mock") === "1" };
}
"""


def gen_web_vanilla(s: dict, w: Writer, d: str, mobile: bool):
    title = s["title"]
    w.write(f"{d}/tokens.css", tokens_css(s))
    w.write(f"{d}/screens.js", screens_js(s))
    w.write(f"{d}/api.js", API_JS.replace("__SVC__", str(s['ports']['service'])))
    nav = "bottom-nav" if mobile else "top-nav"
    w.write(f"{d}/index.html", textwrap.dedent(f"""\
        <!DOCTYPE html>
        <html lang="ko">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
          <title>{title}</title>
          {'<link rel="manifest" href="manifest.json"><meta name="theme-color" content="' + s['design']['colors'].get('primary', '#3b5bdb') + '">' if mobile else ''}
          <link rel="stylesheet" href="tokens.css">
          <link rel="stylesheet" href="style.css">
        </head>
        <body>
          <header class="app-bar"><b>{title}</b></header>
          <main id="view"></main>
          <nav class="{nav}" id="nav"></nav>
          <script type="module" src="app.js"></script>
        </body>
        </html>
        """))
    w.write(f"{d}/style.css", textwrap.dedent(f"""\
        /* 색·글꼴은 tokens.css 변수만 쓴다 (편집툴 디자인 탭에서 고침) */
        * {{ box-sizing: border-box; }}
        body {{ margin: 0; font-family: var(--font); background: var(--color-bg); color: var(--color-text); }}
        .app-bar {{ position: sticky; top: 0; padding: 14px var(--space); background: var(--color-primary); color: #fff; z-index: 2; }}
        main {{ padding: var(--space); max-width: {'560px' if mobile else '1100px'}; margin: 0 auto; padding-bottom: 90px; }}
        .card {{ background: #fff; border-radius: var(--radius); padding: var(--space); box-shadow: 0 1px 3px rgba(0,0,0,.08); margin-bottom: 12px; }}
        .muted {{ color: var(--color-muted); }}
        .mock {{ display: inline-block; font-size: 12px; background: var(--color-mock-bg); color: var(--color-mock-text); padding: 1px 8px; border-radius: 99px; }}
        pre {{ white-space: pre-wrap; word-break: break-all; font-size: 12px; background: var(--color-surface); padding: 10px; border-radius: 8px; }}
        button {{ white-space: nowrap; font: inherit; border: 0; background: var(--color-primary); color: #fff; padding: 10px 16px; border-radius: var(--radius); cursor: pointer; }}
        input, textarea {{ font: inherit; width: 100%; padding: 10px 12px; border: 1px solid var(--color-border); border-radius: var(--radius); }}
        .top-nav {{ position: fixed; top: 10px; right: 16px; display: flex; gap: 6px; z-index: 3; }}
        .top-nav a {{ color: #fff; text-decoration: none; padding: 4px 10px; border-radius: 8px; }}
        .top-nav a.on {{ background: rgba(255,255,255,.2); }}
        @media (max-width: 640px) {{ .top-nav {{ position: sticky; top: 49px; right: auto; overflow-x: auto; background: var(--color-primary); padding: 0 8px 8px; margin: 0; }}
          .top-nav a {{ white-space: nowrap; font-size: 14px; }} }}
        .bottom-nav {{ position: fixed; bottom: 0; left: 0; right: 0; display: flex; background: #fff; border-top: 1px solid var(--color-line);
          padding-bottom: env(safe-area-inset-bottom); }}
        .bottom-nav a {{ flex: 1; text-align: center; padding: 12px 4px; color: var(--color-muted); text-decoration: none; font-size: 13px; }}
        .bottom-nav a.on {{ color: var(--color-primary); font-weight: 700; }}
        .chat {{ display: flex; flex-direction: column; gap: 8px; }}
        .bubble {{ max-width: 80%; padding: 10px 12px; border-radius: 14px; white-space: pre-wrap; }}
        .bubble.me {{ align-self: flex-end; background: var(--color-primary); color: #fff; }}
        .bubble.ai {{ align-self: flex-start; background: var(--color-bubble); }}
        """))
    ai = s.get("ai") or {}
    ai_api = ai.get("endpoint", "")
    w.write(f"{d}/app.js", textwrap.dedent(f"""\
        // 화면 뼈대: 해시 주소(#/경로)로 화면을 바꾼다. 화면 하나 = 파일 하나 (screens/<화면id>.js).
        // 이 파일(app.js)은 여러 명이 고치지 않는다. 화면을 만들 때는 그 화면 파일만 고친다 (병합 충돌 방지).
        import {{ SCREENS, APIS }} from "./screens.js";
        import {{ call }} from "./api.js";
        import {{ loadCopy }} from "./copy.js";

        const $ = (s) => document.querySelector(s);
        const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({{ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }})[c]);
        const AI_API = {json.dumps(ai_api)};
        const AI_IN = {json.dumps(ai.get("input_field", "message"))}, AI_OUT = {json.dumps(ai.get("answer_field", "reply"))};

        async function defaultScreen(el, screen, t = (k, d) => d) {{
          el.innerHTML = `<div class="card"><h2>${{esc(t("title", screen.name))}}</h2><p class="muted">${{esc(t("desc", screen.desc))}}</p></div>`;
          for (const id of screen.apis) {{
            const api = APIS[id];
            if (!api) continue;
            if (id === AI_API) {{ chatBox(el, api); continue; }}
            const box = document.createElement("div");
            box.className = "card";
            box.innerHTML = `<b>${{esc(api.method)}} ${{esc(api.path)}}</b> <span class="muted">불러오는 중…</span>`;
            el.append(box);
            try {{
              const {{ data, mock }} = await call(api);
              box.innerHTML = `<b>${{esc(api.method)}} ${{esc(api.path)}}</b> ${{mock ? '<span class="mock">mock</span>' : ""}}<pre>${{esc(JSON.stringify(data, null, 2))}}</pre>`;
            }} catch (e) {{
              box.innerHTML = `<b>${{esc(api.path)}}</b> <span class="muted">${{esc(e.message)}} — 서비스 백엔드({s['ports']['service']})가 켜져 있나요?</span>`;
            }}
          }}
        }}

        function chatBox(el, api) {{
          const box = document.createElement("div");
          box.className = "card";
          box.innerHTML = `<div class="chat" id="chat"></div><form id="f" style="display:flex;gap:8px;margin-top:12px"><input id="m" placeholder="메시지"><button>보내기</button></form>`;
          el.append(box);
          box.querySelector("#f").onsubmit = async (e) => {{
            e.preventDefault();
            const m = box.querySelector("#m"), text = m.value.trim();
            if (!text) return;
            m.value = "";
            const chat = box.querySelector("#chat");
            chat.insertAdjacentHTML("beforeend", `<div class="bubble me">${{esc(text)}}</div>`);
            try {{
              const {{ data, mock }} = await call(api, {{ body: {{ [AI_IN]: text }} }});
              chat.insertAdjacentHTML("beforeend", `<div class="bubble ai">${{esc(data[AI_OUT])}} ${{mock ? '<span class="mock">mock</span>' : ""}}</div>`);
            }} catch (err) {{ chat.insertAdjacentHTML("beforeend", `<div class="bubble ai">${{esc(err.message)}}</div>`); }}
          }};
        }}

        async function route() {{
          const path = location.hash.replace(/^#/, "") || "/";
          const screen = SCREENS.find((s) => s.route === path) || SCREENS[0];
          $("#nav").innerHTML = SCREENS.filter((s) => s.nav !== false || s === screen).map((s) => `<a href="#${{s.route}}" class="${{s === screen ? "on" : ""}}">${{esc(s.name)}}</a>`).join("");
          const el = $("#view");
          const t = await loadCopy(screen.id);
          let mod = null;
          try {{ mod = await import(`./screens/${{screen.id}}.js`); }} catch (e) {{ console.warn("화면 파일 없음:", screen.id, e); }}
          if (!mod?.default) return defaultScreen(el, screen, t);
          mod.default(el, screen, {{ APIS, call, t, esc, defaultScreen: (e, s) => defaultScreen(e, s, t) }});
        }}
        window.addEventListener("hashchange", route);
        route();
        {'if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");' if mobile else ''}
        """))
    w.write(f"{d}/copy.js", textwrap.dedent("""\
        // 화면 문구: copy/<화면id>.json (편집툴 '화면 문구'에서 고침). 코드에 글을 직접 쓰지 말고 t("키", "기본값")으로.
        export async function loadCopy(screenId) {
          let texts = {};
          try { texts = await (await fetch(`copy/${screenId}.json`, { cache: "no-cache" })).json(); } catch {}
          return (key, fallback = "") => (key in texts ? texts[key] : fallback);
        }
        """))
    for sc in s["screens"]:
        w.write(f"{d}/screens/{sc['id']}.js", textwrap.dedent(f"""\
            // '{sc['name']}' 화면 ({sc.get('route', '')}) — {sc.get('desc', '')}
            // 이 화면은 이 파일만 고친다. 입력: copy/{sc['id']}.json(문구) · assets/ui/{sc['id']}/(이미지) · design/screens/{sc['id']}.json(시안·메모) · design/feedback/(핀)
            // 쓰는 API: {', '.join(sc.get('apis', [])) or '(project.json api 참고)'} — await call(APIS.<id>) → {{ data, mock }}
            export default async function render(el, screen, {{ APIS, call, t, esc, defaultScreen }}) {{
              // TODO: 시안대로 만들기. 지금은 기본 화면(약속 API 결과 그대로)을 보여 준다.
              return defaultScreen(el, screen);
            }}
            """))
        w.write(f"{d}/copy/{sc['id']}.json", json.dumps({"title": sc["name"], "desc": sc.get("desc", "")}, ensure_ascii=False, indent=2) + "\n")
    w.write(f"{d}/assets/ui/.gitkeep", "")
    w.write(f"{d}/components/index.json", "[]\n")
    w.write(f"{d}/components.html", textwrap.dedent("""\
        <!DOCTYPE html>
        <html lang="ko">
        <head>
          <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
          <title>컴포넌트 미리보기</title>
          <link rel="stylesheet" href="tokens.css"><link rel="stylesheet" href="style.css">
          <style>.cmp{background:var(--color-surface);border-radius:var(--radius);padding:var(--space);margin-bottom:16px}
            .var{display:inline-block;margin:6px 12px 6px 0;vertical-align:top}.var small{display:block;color:var(--color-muted);margin-bottom:4px}</style>
        </head>
        <body>
          <main>
            <h1>컴포넌트 미리보기</h1>
            <p class="muted">components/index.json (편집툴 '컴포넌트')에 있는 컴포넌트를 상태별로 보여 줘요. 코드 파일이 없으면 '아직'.</p>
            <div id="list"></div>
          </main>
          <script type="module">
            const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
            const list = await (await fetch("components/index.json", { cache: "no-cache" })).json();
            const out = document.getElementById("list");
            for (const c of list) {
              const box = document.createElement("section");
              box.className = "cmp";
              box.innerHTML = `<h3>${esc(c.name)} <code>${esc(c.file)}</code></h3>`;
              out.append(box);
              let Comp = null;
              try { Comp = (await import(`./components/${c.file}.js?t=${Date.now()}`)).default; } catch { box.innerHTML += `<p class="muted">아직 코드가 없어요 (components/${esc(c.file)}.js)</p>`; continue; }
              const states = (c.variants || "default").split(/[·,/]/).map((v) => v.trim()).filter(Boolean);
              for (const st of states) {
                const v = document.createElement("div");
                v.className = "var";
                v.innerHTML = `<small>${esc(st)}</small>`;
                const html = Comp({ state: st, label: c.name });
                if (typeof html === "string") v.insertAdjacentHTML("beforeend", html); else if (html instanceof Node) v.append(html);
                box.append(v);
              }
            }
            if (!list.length) out.innerHTML = '<p class="muted">아직 컴포넌트가 없어요</p>';
          </script>
        </body>
        </html>
        """))
    if mobile:
        w.write(f"{d}/manifest.json", json.dumps({"name": title, "short_name": title[:12], "start_url": "./", "display": "standalone",
                                                   "background_color": s["design"]["colors"].get("bg", "#ffffff"),
                                                   "theme_color": s["design"]["colors"].get("primary", "#3b5bdb"), "icons": []},
                                                  ensure_ascii=False, indent=2) + "\n")
        w.write(f"{d}/sw.js", textwrap.dedent("""\
            // 오프라인에서도 앱 껍데기는 열리게 (API 응답은 캐시하지 않음)
            const CACHE = "shell-v1";
            const SHELL = ["./", "index.html", "style.css", "tokens.css", "app.js", "api.js", "copy.js", "screens.js", "manifest.json"];
            self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL))));
            self.addEventListener("fetch", (e) => {
              const url = new URL(e.request.url);
              if (url.origin !== location.origin) return;
              e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
            });
            """))


def gen_web_react(s: dict, w: Writer, d: str):
    w.write(f"{d}/package.json", json.dumps({
        "name": slug(s["name"]) + "-web", "private": True, "type": "module",
        "scripts": {"dev": "vite --host", "build": "vite build", "preview": "vite preview"},
        "dependencies": {"react": "latest", "react-dom": "latest"},
        "devDependencies": {"vite": "latest", "@vitejs/plugin-react": "latest"}}, indent=2) + "\n")
    w.write(f"{d}/vite.config.js", 'import { defineConfig } from "vite";\nimport react from "@vitejs/plugin-react";\n\nexport default defineConfig({ plugins: [react()], server: { port: ' + str(s["ports"]["frontend"]) + ' } });\n')
    w.write(f"{d}/index.html", f'<!DOCTYPE html>\n<html lang="ko">\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n  <title>{s["title"]}</title>\n</head>\n<body>\n  <div id="root"></div>\n  <script type="module" src="/src/main.jsx"></script>\n</body>\n</html>\n')
    w.write(f"{d}/tokens.css", tokens_css(s))
    w.write(f"{d}/src/screens.js", screens_js(s))
    w.write(f"{d}/src/api.js", API_JS.replace("__SVC__", str(s['ports']['service'])))
    w.write(f"{d}/src/main.jsx", 'import React from "react";\nimport { createRoot } from "react-dom/client";\nimport "../tokens.css";\nimport App from "./App.jsx";\n\ncreateRoot(document.getElementById("root")).render(<App />);\n')
    w.write(f"{d}/src/App.jsx", textwrap.dedent("""\
        // 화면 뼈대: #/경로로 화면을 고르고, 화면마다 약속 API를 불러 보여 준다. 화면을 만들 때 SCREEN_COMPONENTS에 컴포넌트를 넣는다.
        import { useEffect, useState } from "react";
        import { SCREENS, APIS } from "./screens.js";
        import { call } from "./api.js";

        const SCREEN_COMPONENTS = {
          // home: HomeScreen,
        };

        function ApiPreview({ id }) {
          const [state, setState] = useState({ loading: true });
          useEffect(() => {
            call(APIS[id]).then((r) => setState(r)).catch((e) => setState({ error: e.message }));
          }, [id]);
          const api = APIS[id];
          return (
            <div style={{ background: "#fff", borderRadius: "var(--radius)", padding: 16, marginBottom: 12 }}>
              <b>{api.method} {api.path}</b> {state.mock && <span style={{ background: "var(--color-mock-bg)", padding: "1px 8px", borderRadius: 99 }}>mock</span>}
              {state.loading ? <p>불러오는 중…</p> : state.error ? <p>{state.error} — 서비스 백엔드가 켜져 있나요?</p>
                : <pre style={{ whiteSpace: "pre-wrap" }}>{JSON.stringify(state.data, null, 2)}</pre>}
            </div>
          );
        }

        function DefaultScreen({ screen }) {
          return (
            <div>
              <h2>{screen.name}</h2>
              <p style={{ color: "var(--color-muted)" }}>{screen.desc}</p>
              {screen.apis.filter((id) => APIS[id]).map((id) => <ApiPreview key={id} id={id} />)}
            </div>
          );
        }

        export default function App() {
          const [path, setPath] = useState(location.hash.replace(/^#/, "") || "/");
          useEffect(() => {
            const on = () => setPath(location.hash.replace(/^#/, "") || "/");
            window.addEventListener("hashchange", on);
            return () => window.removeEventListener("hashchange", on);
          }, []);
          const screen = SCREENS.find((s) => s.route === path) || SCREENS[0];
          const Comp = SCREEN_COMPONENTS[screen.id] || DefaultScreen;
          return (
            <div style={{ fontFamily: "var(--font)", background: "var(--color-bg)", color: "var(--color-text)", minHeight: "100vh" }}>
              <header style={{ background: "var(--color-primary)", color: "#fff", padding: 14, display: "flex", gap: 12 }}>
                {SCREENS.map((s) => <a key={s.id} href={"#" + s.route} style={{ color: "#fff", fontWeight: s === screen ? 700 : 400 }}>{s.name}</a>)}
              </header>
              <main style={{ padding: 16, maxWidth: 1100, margin: "0 auto" }}><Comp screen={screen} /></main>
            </div>
          );
        }
        """))


def gen_expo(s: dict, w: Writer, d: str):
    c = s["design"]["colors"]
    w.write(f"{d}/package.json", json.dumps({
        "name": slug(s["name"]) + "-app", "version": "1.0.0", "main": "index.js", "private": True,
        "scripts": {"start": "expo start", "web": f"expo start --web --port {s['ports']['frontend']}", "android": "expo start --android", "ios": "expo start --ios"},
        "dependencies": {"expo": "latest", "react": "*", "react-native": "*", "react-dom": "*", "react-native-web": "*", "@expo/metro-runtime": "*"}},
        indent=2) + "\n")
    w.write(f"{d}/index.js", 'import { registerRootComponent } from "expo";\nimport App from "./App";\n\nregisterRootComponent(App);\n')
    w.write(f"{d}/app.json", json.dumps({"expo": {"name": s["title"], "slug": slug(s["name"]), "version": "1.0.0", "orientation": "portrait",
                                                   "web": {"bundler": "metro"}}}, ensure_ascii=False, indent=2) + "\n")
    w.write(f"{d}/theme.json", json.dumps({"color": {**NEUTRALS, **c}, "radius": {"base": 12}, "space": {"base": 16}}, ensure_ascii=False, indent=2) + "\n")
    w.write(f"{d}/src/screens.js", screens_js(s))
    w.write(f"{d}/src/api.js", textwrap.dedent("""\
        // 서비스 백엔드 주소: 휴대폰(Expo Go)에서는 localhost가 휴대폰 자신이라, 팀 서버 컴퓨터의 와이파이 IP를 넣어야 해요.
        // .env 대신 app.json "extra"나 아래 값을 바꿔요. 웹(expo start --web)에서는 자동으로 화면을 연 주소를 써요.
        import { Platform } from "react-native";
        export const API_BASE = Platform.OS === "web" ? `${location.protocol}//${location.hostname}:8000` : "http://192.168.0.10:8000"; // ← 팀 서버 IP

        export async function call(api, { query = {}, body } = {}) {
          let path = api.path;
          const q = { ...(api.query || {}), ...query };
          for (const k of Object.keys(q)) if (path.includes(`{${k}}`)) { path = path.replace(`{${k}}`, encodeURIComponent(q[k])); delete q[k]; }
          const qs = Object.entries(q).filter(([, v]) => v !== "" && v != null).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
          const res = await fetch(API_BASE + path + (qs ? "?" + qs : ""), {
            method: api.method, headers: { "Content-Type": "application/json" },
            body: ["POST", "PUT", "PATCH"].includes(api.method) ? JSON.stringify(body ?? api.body ?? {}) : undefined,
          });
          if (!res.ok) throw new Error(`API 오류 ${res.status}`);
          return { data: await res.json(), mock: res.headers.get("X-Mock") === "1" };
        }
        """).replace(":8000", f":{s['ports']['service']}"))
    w.write(f"{d}/App.js", textwrap.dedent("""\
        // 앱 뼈대: 아래 탭으로 화면을 바꾸고, 화면마다 약속 API를 불러 보여 준다. 화면을 만들 때 SCREEN_COMPONENTS에 넣는다.
        import { useEffect, useState } from "react";
        import { SafeAreaView, ScrollView, Text, TouchableOpacity, View } from "react-native";
        import theme from "./theme.json";
        import { SCREENS, APIS } from "./src/screens";
        import { call } from "./src/api";

        const SCREEN_COMPONENTS = {};

        function ApiPreview({ id }) {
          const [s, set] = useState({ loading: true });
          useEffect(() => { call(APIS[id]).then(set).catch((e) => set({ error: e.message })); }, [id]);
          return (
            <View style={{ backgroundColor: "#fff", borderRadius: theme.radius.base, padding: 14, marginBottom: 10 }}>
              <Text style={{ fontWeight: "700" }}>{APIS[id].method} {APIS[id].path} {s.mock ? "· mock" : ""}</Text>
              <Text selectable style={{ fontSize: 12, marginTop: 6 }}>{s.loading ? "불러오는 중…" : s.error ? s.error : JSON.stringify(s.data, null, 2)}</Text>
            </View>
          );
        }

        function DefaultScreen({ screen }) {
          return (
            <ScrollView contentContainerStyle={{ padding: theme.space.base }}>
              <Text style={{ fontSize: 22, fontWeight: "800", color: theme.color.text }}>{screen.name}</Text>
              <Text style={{ color: theme.color.muted, marginBottom: 12 }}>{screen.desc}</Text>
              {screen.apis.filter((id) => APIS[id]).map((id) => <ApiPreview key={id} id={id} />)}
            </ScrollView>
          );
        }

        export default function App() {
          const [cur, setCur] = useState(SCREENS[0].id);
          const screen = SCREENS.find((s) => s.id === cur);
          const Comp = SCREEN_COMPONENTS[cur] || DefaultScreen;
          return (
            <SafeAreaView style={{ flex: 1, backgroundColor: theme.color.bg }}>
              <View style={{ flex: 1 }}><Comp screen={screen} /></View>
              <View style={{ flexDirection: "row", borderTopWidth: 1, borderColor: theme.color.line, backgroundColor: "#fff" }}>
                {SCREENS.map((s) => (
                  <TouchableOpacity key={s.id} onPress={() => setCur(s.id)} style={{ flex: 1, padding: 12, alignItems: "center" }}>
                    <Text style={{ color: s.id === cur ? theme.color.primary : theme.color.muted, fontWeight: s.id === cur ? "700" : "400" }}>{s.name}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </SafeAreaView>
          );
        }
        """))


# ------------------------------------------------------------------ 문서
def gen_docs(s: dict, w: Writer):
    P = s["ports"]
    st = s["stack"]
    d = st["frontend_dir"]
    ai = s.get("ai") or {}
    roles_tbl = "\n".join(f"| {r['label']} | {', '.join(m['name'] for m in s['members'] if r['id'] in m.get('roles', [])) or '(팀 결정: )'} | {r['desc']} |" for r in s["roles"])
    front_run = {
        "web-vanilla": f"python -m http.server {P['frontend']} --directory {d}",
        "mobile-pwa": f"python -m http.server {P['frontend']} --directory {d}",
        "web-react": f"cd {d}\nnpm install\nnpm run dev",
        "mobile-expo": f"cd {d}\nnpm install\nnpx expo install --fix   # Expo SDK에 맞게 버전 정리\nnpm run web                # 브라우저({P['frontend']}). 휴대폰은 npm start 후 Expo Go로 QR",
    }[st["frontend"]]
    event = s.get("event", {})
    ms = "\n".join(f"| {m['at'][:16].replace('T', ' ')} | {m['label']} |" for m in event.get("milestones", []))
    plan = s.get("plan") or {}
    feats = "\n".join(f"- [{ {'must': '필수', 'should': '있으면 좋음', 'could': '여유 되면'}.get(f.get('priority'), f.get('priority', ''))}] **{f['name']}** — {f.get('desc', '')}"
                      for f in plan.get("features", []))
    ai_rules = "\n".join(f"- [ ] {r}" for r in ai.get("rules", []))
    extra_rules = "\n".join(f"- [ ] {r}" for r in s.get("rules", []))
    ai_section = ("\n## 6. AI 기능\n\n" + ai_rules + "\n- 프롬프트: `ai/prompts/` (편집툴 AI 탭) · 평가 세트: `ai/evals.json`"
                  " — 프롬프트를 바꾸면 평가를 다시 돌린다\n") if ai else ""
    ai_readme = ("\n## AI 키\n\n`.env`의 `AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL` (+ OpenAI 호환 서버면 `AI_BASE_URL`)."
                 " 비어 있으면 mock 답으로 돌아요.\n") if ai else ""

    team1 = s.get("console") == "team1"
    console_hint = (f"편집툴(1팀편집툴): 서비스 백엔드와 같이 켜짐 → http://<팀 서버 IP>:{P['service']}/console" if team1 else
                    f"편집툴: `uvicorn console.main:app --host 0.0.0.0 --port {P['console']}` (팀 서버) → http://<팀 서버 IP>:{P['console']}")
    claude_md = (f"""# {s['title']} — 팀 필수 규칙

> {s.get('one_liner', '')}
> {event.get('name', '')} · {console_hint}
> `(팀 결정: )` 칸은 회의에서 정한 뒤 채워요.

## 클로드 코드에게

- 이 파일과 `project.json`이 팀의 약속이에요. 코드를 만들거나 고칠 때 지켜 주세요.
- 규칙을 어기게 되는 요청을 받으면 만들기 전에 멈추고 어떤 규칙과 어긋나는지 먼저 말해 주세요.
- `(팀 결정: )`으로 비어 있는 항목은 마음대로 정하지 말고 먼저 물어봐 주세요.
- `project.json`의 `api`(연결 약속: 주소·JSON 모양)를 바꿔야 하면, 바꾸기 전에 먼저 알려 주세요.
- 새 설치·실행 명령어가 생기면 README에 적을 내용을 함께 알려 주세요.

## 0. 끝내야 하는 것

**화면 → API → (DB{', AI' if ai else ''}) → 화면**이 처음부터 끝까지 한 번 도는 것. 시연에서 보여 줄 흐름이 먼저, 꾸미기는 나중.

- 단계마다 가장 작은 버전으로 먼저 끝까지 연결해 보고, 그다음에 채워요. 스텁(mock)이 있어서 첫날부터 화면이 API를 부를 수 있어요.
- 필수 기능이 다 돌기 전에는 '있으면 좋음' 기능을 만들지 않아요.

{feats}

## 1. 키와 비밀값

- [ ] DB 주소, AI 키, 팀 PIN은 `.env`에만. `.env`는 Git에 올리지 않는다 (`.env.example`에 이름만)
- [ ] 브라우저·앱 코드에 키를 넣지 않는다. AI는 서비스 백엔드에서만 부른다
- [ ] 다른 팀 키를 빌려 쓰지 않는다

## 2. Git

- [ ] main에 직접 올리지 않는다. 브랜치 이름: `종류/내용` (feat/, fix/, design/, data/, ai/, docs/)
- [ ] PR로 올리고 병합은 병합 담당이 한다 — 병합 담당: (팀 결정: )
- [ ] 다른 사람 담당 파일은 통째로 바꾸지 않는다. 필요하면 먼저 말한다

## 3. 연결 약속은 먼저, 바꿀 땐 먼저 알리기

- 원본: `project.json`의 `api` (편집툴 백엔드 탭 '연결 약속'에서 보기). 응답 칸 이름·자료형을 바꾸면 화면이 깨져요.
- mock 응답에는 `X-Mock: 1` 머리글이 붙어요. 진짜로 만들면 `backend/routes/<api>.py`에서 `mock()`을 지워요.
- DB 표는 `db/schema/<표>.sql`로 먼저 남기고(`CREATE TABLE IF NOT EXISTS`) `python -m backend.db_init`으로 만든다. 남의 표는 읽기만.

## 3-1. AI가 먼저 읽을 입력 파일

편집툴에서 팀원이 넣은 것은 모두 저장소 파일로 저장돼요. 코드를 만들기 전에 해당 파일을 읽는다.

**실시간 공유 파일** (아래 표에서 `team/tasks` 를 뺀 전부): 편집툴이 공유 DB와 1~2초마다 맞춰서 팀원 변경이 내 폴더에 바로 들어와요.
- 고쳐도 된다 (문구·컴포넌트 목록 상태 등). 고치면 몇 초 안에 팀 전체에 퍼진다.
- 같은 파일을 팀원이 거의 동시에 고치면 먼저 저장된 쪽이 남고, 늦은 쪽은 `.console/conflicts/`에 보관된다.
- 코드 PR에 섞지 않는다. main에는 편집툴 깃허브 탭 '공유본 스냅샷 기록'으로만 올린다.

| 무엇 | 파일 |
|---|---|
| 화면·API·표 정의 | `project.json` |
| 요구사항 · 기능정의서 · IA · 핵심 플로우 | `docs/spec/` (requirements · features · ia) |
| 공통 컴포넌트 (이름·변형·근거 이미지·피그마) | `design/components/*.json` → 코드 `{d}/components/` |
| 화면별 시안 링크·메모·상태 | `design/screens/<화면>.json` |
| 피그마·프로토타입 링크 | `design/links/*.json` |
| 버튼·이미지 (파일 / 설명) | `{d}/assets/ui/<화면>/` / `design/assets/<화면>/*.json` |
| 화면 문구 (코드에 글을 직접 쓰지 않기) | `{d}/copy/<화면>.json` |
| 화면 피드백 핀 (고치면 status를 done으로) | `design/feedback/*.json` |
| 색·글꼴 (#색 직접 쓰지 않기) | `{s['design']['tokens_file']}` |
| 체크리스트 할 일별 지시서 | `team/tasks/<항목>.md` |

## 3-2. 파일 주인 (여러 AI가 같은 파일을 고치지 않게)

| 파일 | 주인 | 다른 사람은 |
|---|---|---|
| `project.json`, `CLAUDE.md` | 기획 | PR로 요청 |
| `backend/routes/<api>.py` | 그 API 담당 (체크리스트) | 읽기만 |
| `{d}/screens/<화면>.js` (또는 화면 파일) | 그 화면 담당 | 읽기만 |
| `design/`, `{d}/assets/`, `{d}/copy/`, 토큰 | 디자인 | 편집툴로 넣기 |
| `{d}/app.js`, `backend/routes/__init__.py`, `backend/main.py` | 고치지 않음 (자동 연결) | — |

- 새 API = 새 파일 `backend/routes/<id>.py`, 새 화면 = 새 파일. 공용 파일을 고쳐야 하면 먼저 팀에 말한다.

## 3-3. PR 전에

- `python scripts/check.py` 가 통과해야 PR (GitHub Actions도 같은 검사를 돌려요). 발표 전에는 `--strict` (mock 없음).

## 4. 개발 환경

| 정할 것 | 값 |
|---|---|
| 백엔드 | FastAPI (Python) |
| 화면 | {st['frontend']} (`{d}/`) |
| DB | PostgreSQL (팀 서버 컴퓨터) |
| Python 버전 | (팀 결정: ) |

- 가상환경(venv) + `requirements.txt`. 받은 뼈대의 기술을 그대로 쓰고 다른 기술로 갈아타지 않는다.

## 5. AI 코딩 도구

- [ ] AI가 만든 코드는 **내가 발표에서 설명할 수 있을 때만** 넣는다
- [ ] 편집툴 체크리스트의 '명령 복사' 또는 `team/tasks/<항목>.md`로 시작하면 이 규칙이 같이 따라가요
- [ ] 마지막 완성은 편집툴 홈의 '통합 명령'을 main(또는 통합 브랜치)에서 AI에 넣어서 한다
{ai_section}
## 7. 역할

| 역할 | 담당 | 하는 일 |
|---|---|---|
{roles_tbl}

## 8. 기록

- 정한 것 → 편집툴 기획 탭 '결정 기록' (발표 때 '왜?'의 근거)
- 오류와 해결 → (팀 결정: )
{extra_rules}

## 일정

| 언제 | 무엇 |
|---|---|
{ms or '| (팀 결정: ) | |'}
""")
    if team1:
        with open(os.path.join(ASSETS, "templates", "dashboard-team1", "claude_naming_rules.md"), encoding="utf-8") as f:
            prefixes = ", ".join(f"`{p}`" for p, _ in (s.get("datasets") or [])) or "(팀 결정: )"
            claude_md += "\n" + f.read().replace("{{PREFIXES}}", prefixes)
    w.write("CLAUDE.md", claude_md)

    console_cmd = (f"uvicorn backend.main:app --reload --port {P['service']}   # 서비스 + 편집툴(/console)" if team1
                   else f"uvicorn console.main:app --port {P['console']}           # 내 편집툴 → http://localhost:{P['console']}")
    console_port = P["service"] if team1 else P["console"]
    if team1:
        console_row = (f"| http://localhost:{P['service']}/console | **1팀편집툴(대시보드형)** — 완성 체크리스트 · 데이터 보기 · 데이터 품질 · 지표 결합 · "
                       "대시보드 미리보기 · 표 조합 · AI 숫자·프롬프트 · API 시험대 · 표 편집 · 이름 규칙 · 깃허브 |")
        run_lines = f"uvicorn backend.main:app --reload --host 0.0.0.0 --port {P['service']}   # 서비스 + 편집툴(/console)"
    else:
        console_row = (f"| http://localhost:{P['console']} | **팀 편집툴** — 홈(대시보드·체크리스트), 역할 탭({', '.join(r['label'] for r in s['roles'])}), 깃허브, 설정 |")
        run_lines = (f"uvicorn console.main:app --host 0.0.0.0 --port {P['console']}            # 1) 편집툴\n"
                     f"uvicorn backend.main:app --reload --host 0.0.0.0 --port {P['service']}   # 2) 서비스 백엔드")
    w.write("README.md", f"""# {s['title']}

{s.get('one_liner', '')}

| 주소 | 무엇 |
|---|---|
{console_row}
| http://localhost:{P['service']}/docs | 서비스 API 문서 (Swagger) |
| {s['urls'].get('frontend') or s['urls'].get('app')} | 화면 |

## 가장 빠르게 켜기

Windows는 `start.bat` 더블클릭, macOS는 `bash start.sh`. 가상환경·패키지·.env를 준비하고 편집툴·서비스·화면을 한 번에 켜요.
DB(DATABASE_URL)가 없어도 '혼자 모드'로 켜져요 (내 폴더에만 저장). 공유 DB 주소를 넣으면 기획·디자인·체크가 팀원과 실시간으로 맞춰져요.

## 구조 한눈에

```
각자 노트북: 편집툴(:{console_port}) + 서비스(:{P['service']}) + 내 폴더(VS Code·Claude Code)
                 │ 기획·디자인·체크·피드백 (실시간)
                 ▼
          클라우드 PostgreSQL (Supabase 무료) ← 팀 공유 원본
GitHub = 코드 + 최종 저장소 · 심사용 주소 = GitHub main을 배포 (아래 '배포')
```

- **실시간 공유**: 기획(docs/spec)·화면 목록(project.json)·디자인(design/)·문구(copy)·버튼 이미지·컴포넌트 목록·토큰·AI 프롬프트는
  편집툴이 공유 DB와 1~2초마다 맞춰요. 누가 고치든 모두의 화면과 **내 폴더 파일**이 바로 바뀌어서 내 AI가 git 없이 최신 기획을 읽어요.
- **코드**(화면·API·컴포넌트 코드)는 지금처럼 브랜치 → 기록 → PR로 GitHub에서 모아요.
- 공유 파일은 깃허브 탭에서 '공유본 스냅샷 기록'으로 main에 한 번씩 올려요 (배포 전에 꼭).

## 처음 한 번 (팀에서 한 명)

1. **공유 DB 만들기 (Supabase 무료)**: supabase.com → New project → DB 비밀번호 정하기
2. 프로젝트 화면 위쪽 **Connect** → **Session pooler** 주소 복사
   (학교·행사장 와이파이는 대부분 IPv4라 'Direct connection' 대신 이것. 배포 서버에는 'Transaction pooler'도 돼요)
3. 팀원에게 주소를 **비공개로** 전달 (단톡방 공지·깃허브에 올리지 않기)
4. 내 노트북에서 아래 '각자 노트북' 순서 → `python -m backend.db_init`로 표 만들기

> 무료 프로젝트는 1주일 동안 쓰지 않으면 잠들어요. 행사 전날 Supabase 대시보드에서 **Resume**을 눌러 두세요.
> 인터넷이 안 되는 곳이면: 한 노트북에 Docker로 PostgreSQL을 띄우고 (`docker run -d --name hackdb -e POSTGRES_PASSWORD=<비밀번호> -p 5432:5432 postgres:16`)
> 그 노트북 IP로 접속해요. 같은 와이파이에서 서로 안 보이면(기기 격리) Tailscale 같은 사설망을 써요.

```powershell
python -m backend.db_init           # db/schema/*.sql로 표 만들기
```

## 실행

터미널 3개 (팀 서버 컴퓨터):

```powershell
{run_lines}
```

```powershell
{front_run}
```

## 각자 노트북 (모두)

```powershell
git clone <저장소 주소>
cd <폴더>
copy .env.example .env      # DATABASE_URL = 공유 DB 주소 (Session pooler, 비밀번호 넣기)
start.bat                   # macOS: bash start.sh → 편집툴·서비스·화면이 같이 켜짐
```

- 편집툴 머리글의 **실시간** 점이 초록이면 공유 DB와 맞춰지는 중이에요 (노랑 '혼자' = .env에 DB 없음, 빨강 '끊김' = 연결 문제).
- **깃허브 버튼**(브랜치·기록·업로드·불러오기)은 내 노트북 편집툴(localhost)에서 동작해요.
  공유 파일 때문에 pull이 막히지 않도록 편집툴의 '불러오기·최신 main 받기·브랜치 이동' 버튼을 쓰는 걸 권해요.
  VS Code에서 직접 pull하다 '로컬 변경이 덮어써진다'고 막히면, 편집툴 깃허브 탭에서 같은 버튼을 누르세요 (공유 파일은 DB에 있으니 안전).
- **VS Code·Claude Code**: AI 명령 옆 **'Claude Code에 붙여넣기'**를 누르면 VS Code가 이 폴더를 열고 Claude Code 채팅 입력칸에 명령이 들어가요.
  바로 실행하지 않아요 — 확인·수정한 뒤 직접 Enter. 처음 보낸 채팅을 기억해서 다음 버튼부터 **같은 채팅**에 이어서 넣어요 (설정 탭에서 다른 채팅으로 바꾸기).
  필요한 것: VS Code + Claude Code 확장. 브라우저가 'Visual Studio Code 열기'를 물으면 허용. 긴 명령은 `.console/prompts/`에 파일로 넘겨요.
- PR 목록·체크리스트 자동 연결: 내 노트북에서 `gh auth login` 한 번
- 다른 팀원 화면을 같은 와이파이에서 볼 때: `http://<그 노트북 IP>:{console_port}` + 팀 PIN (설정 탭에 표시)

## 공유 링크 (휴대폰 확인·멘토 공유)

```powershell
cloudflared tunnel --url http://localhost:{P['service']}
```

배포 없이 내 노트북 서비스를 잠깐 인터넷 주소(https://….trycloudflare.com)로 열어요. Ctrl+C로 끄면 주소도 사라져요.
서비스 서버가 화면까지 같이 내보내서 주소 하나로 돼요. 공개 주소라 `--allowed-mail 이메일`로 들어올 사람을 정하거나, AI 호출 제한을 켜 두세요.

## 배포 (심사위원용 고정 주소)

배포되는 것은 **GitHub main의 코드**, 데이터는 **클라우드 DB**예요.

1. 시연용 DB를 따로 만들기 (Supabase 프로젝트 하나 더 → 테스트 데이터가 심사 화면에 안 섞임) → `DATABASE_URL=<시연용> python -m backend.db_init`
2. 깃허브 탭 **'공유본 스냅샷 기록'** → 업로드 → PR → main 병합 (최신 문구·이미지가 main에 들어감)
3. Render(render.com) → New → Blueprint → 이 저장소 → `render.yaml`대로 생성 → 환경변수 `DATABASE_URL`(시연용), AI 키 입력
4. 주소를 project.json `urls.deploy`에 적으면 체크리스트가 확인해요

- 무료 서버는 15분 동안 요청이 없으면 잠들고 깨는 데 1분쯤 걸려요 → 심사 직전에 한 번 열어 두기
- 서버에 저장한 파일은 재시작하면 사라져요 → 데이터는 DB에만
- AI 호출 제한: `.env`(배포 서비스 환경변수)의 `AI_RATE_PER_MIN`(1분에 한 사람, 기본 10), `AI_DAILY_LIMIT`(하루 전체, 기본 300)
- Vercel도 FastAPI를 지원하지만, 오래 걸리는 AI 응답의 시간 제한은 플랜마다 달라서 확인이 필요해요
{ai_readme}
## 폴더

| 폴더 | 무엇 |
|---|---|
| `console/` | 팀 편집툴 (스킬이 만든 것. 고칠 일이 거의 없음) |
| `backend/` | 서비스 백엔드. `api.py`의 mock을 하나씩 진짜로 |
| `{d}/` | 화면 |
| `db/schema/` | 표 만들기 SQL |
{'| `ai/` | 프롬프트, 평가 세트 |' if ai else ''}
| `docs/` | 기획안, 결정 기록 |
| `project.json` | 프로젝트 스펙 — 역할, 화면, 연결 약속(API), 체크리스트 |
""")

    plan_md = f"# {s['title']} 기획안\n\n> {s.get('one_liner', '')}\n\n"
    for key, label in (("problem", "문제"), ("target", "누구를 위해"), ("solution", "해결"), ("value", "왜 우리 것이어야 하나")):
        if plan.get(key):
            plan_md += f"## {label}\n\n{plan[key]}\n\n"
    if feats:
        plan_md += f"## 기능\n\n{feats}\n\n"
    if plan.get("out_of_scope"):
        plan_md += "## 이번에 안 하는 것\n\n" + "\n".join(f"- {x}" for x in plan["out_of_scope"]) + "\n\n"
    plan_md += "## 화면\n\n" + "\n".join(f"- **{x['name']}** (`{x['route']}`) — {x.get('desc', '')}" for x in s["screens"]) + "\n"
    w.write("docs/plan.md", plan_md)
    # 기획 문서 시드 (docs/spec): 기획안 기능 → 요구사항·기능, 화면 → IA. 편집툴 기획 탭에서 다듬는다
    prio = {"must": "Must", "should": "Should", "could": "Could"}
    reqs, feats_seed, fmap = [], [], {}
    for i, f in enumerate(plan.get("features", []), 1):
        rid = f"R-{i:02d}"
        reqs.append({"id": rid, "kind": "기능", "name": f["name"], "desc": f.get("desc", ""), "priority": prio.get(f.get("priority"), "Should"), "source": "기획안"})
        if f.get("priority") == "must":
            fid = f"F-{len(feats_seed) + 1:02d}"
            feats_seed.append({"id": fid, "name": f["name"], "desc": f.get("desc", ""), "reqs": rid, "ai_fail": ""})
            if f.get("id"):
                fmap[f["id"]] = fid
    ia_seed = {"tabs": [{"id": f"탭 {i + 1}", "name": sc["name"], "does": sc.get("desc", ""), "center": False} for i, sc in enumerate(s["screens"])],
               "extras": [], "menu": [{"tab": sc["name"], "d1": sc["name"], "d2": sc["name"], "d3": "", "screen_id": sc["id"].upper(), "screen_name": sc["name"],
                                       "desc": sc.get("desc", ""), "features": fmap.get(sc.get("feature"), "")} for sc in s["screens"]],
               "flow": {"task": plan.get("solution", "") or s.get("one_liner", ""), "order": " → ".join(sc["id"].upper() for sc in s["screens"]), "ai_fail": ""}}
    w.write("docs/spec/requirements.json", json.dumps(reqs, ensure_ascii=False, indent=2) + "\n")
    w.write("docs/spec/features.json", json.dumps({"features": feats_seed, "ai": {}}, ensure_ascii=False, indent=2) + "\n")
    w.write("docs/spec/ia.json", json.dumps(ia_seed, ensure_ascii=False, indent=2) + "\n")
    w.write("docs/spec/README.md", "# docs/spec — 기획 문서 (AI가 읽는 곳)\n\n편집툴 기획 탭에서 저장하면 requirements.md · features.md · ia.md가 표로 다시 써져요.\n"
                                   "형식은 팀 작업 시트(미션 5·6)와 같고, 엑셀(.xlsx) 가져오기도 돼요.\n")
    # 한 번에 켜기 (처음 한 번 준비 + 편집툴·서비스·화면)
    front_cmd = {"web-vanilla": f"python -m http.server {P['frontend']} --directory {d}", "mobile-pwa": f"python -m http.server {P['frontend']} --directory {d}",
                 "web-react": f"cd {d} && npm install && npm run dev", "mobile-expo": f"cd {d} && npm install && npm run web"}[st["frontend"]]
    console_line = "" if team1 else f'start "console" cmd /k "venv\\Scripts\\activate.bat && uvicorn console.main:app --port {P["console"]}"\r\n'
    open_url = f"http://localhost:{P['service']}/console/" if team1 else f"http://localhost:{P['console']}/"
    w.write("start.bat", (
        "@echo off\r\nsetlocal\r\ncd /d \"%~dp0\"\r\n"
        "where python >nul 2>nul\r\n"
        "if errorlevel 1 (\r\n  echo [!] Python 3.10+ is required. Install from python.org and check \"Add python.exe to PATH\".\r\n  pause\r\n  exit /b 1\r\n)\r\n"
        "rem first run: venv + packages + .env\r\n"
        "if not exist venv python -m venv venv\r\n"
        "call venv\\Scripts\\activate.bat\r\n"
        "python -m pip install -q -r requirements.txt\r\n"
        "if errorlevel 1 (\r\n  echo [!] pip install failed. Check the error above.\r\n  pause\r\n  exit /b 1\r\n)\r\n"
        "if not exist .env (\r\n  copy .env.example .env >nul\r\n  echo [i] Created .env - run \"python scripts\\setup.py\" to add the shared DB address.\r\n)\r\n"
        + console_line +
        f'start "service" cmd /k "venv\\Scripts\\activate.bat && uvicorn backend.main:app --reload --port {P["service"]}"\r\n'
        f'start "screen" cmd /k "{front_cmd}"\r\n'
        f"timeout /t 4 >nul\r\nstart \"\" {open_url}\r\n"))
    w.write("start.sh", (
        "#!/usr/bin/env bash\n# macOS·Linux: 한 번에 켜기 (Ctrl+C로 모두 끔)\ncd \"$(dirname \"$0\")\"\n"
        "[ -d venv ] || python3 -m venv venv\n. venv/bin/activate && pip install -q -r requirements.txt\n"
        "[ -f .env ] || { cp .env.example .env; echo '.env를 만들었어요. DATABASE_URL에 공유 DB 주소를 넣으면 팀원과 실시간으로 공유돼요.'; }\n"
        "trap 'kill 0' EXIT\n"
        + ("" if team1 else f"uvicorn console.main:app --port {P['console']} &\n")
        + f"uvicorn backend.main:app --reload --port {P['service']} &\n"
        + f"({front_cmd}) &\nsleep 3; echo '열기: {open_url}'\nwait\n"))
    # 자동 검사 + GitHub Actions
    # 스킬 저장 시 숨김 폴더(.github)가 빠지므로 원본은 github/에 두고 .github/로 씀
    for src, rel in (("scripts/check.py", "scripts/check.py"), ("github/workflows/check.yml", ".github/workflows/check.yml")):
        with open(os.path.join(ASSETS, "repo", src), encoding="utf-8") as f:
            w.write(rel, f.read())
    # AI가 읽는 디자인 입력 폴더 (입력 하나 = 파일 하나)
    for sc in s["screens"]:
        w.write(f"design/screens/{sc['id']}.json", json.dumps({"status": "todo", "figma": "", "notes": ""}, ensure_ascii=False, indent=2) + "\n")
        if not os.path.exists(os.path.join(w.root, d, "copy", f"{sc['id']}.json")):
            w.write(f"{d}/copy/{sc['id']}.json", json.dumps({"title": sc["name"], "desc": sc.get("desc", "")}, ensure_ascii=False, indent=2) + "\n")
    for keep in ("design/links/.gitkeep", "design/assets/.gitkeep", "design/feedback/.gitkeep", "design/components/.gitkeep", f"{d}/assets/ui/.gitkeep"):
        w.write(keep, "")
    w.write("design/README.md", f"""# design/ — 디자인 입력 (AI가 읽는 곳)

편집툴 디자인 탭에서 넣으면 여기에 파일로 저장돼요. 화면을 만드는 AI는 이 폴더를 먼저 읽어요.

| 폴더 | 무엇 | 편집툴 |
|---|---|---|
| `screens/<화면>.json` | 화면 상태 · 피그마 링크 · 메모 | 화면 목록 |
| `links/*.json` | 프로토타입·디자인 파일 링크 | 피그마·링크 |
| `assets/<화면>/<이름>.json` | 이미지 설명 (실제 파일은 `{d}/assets/ui/<화면>/`) | 버튼·이미지 |
| `feedback/*.json` | 화면 위 핀 피드백 (x·y %, 글, 상태) | 미리보기 피드백 모드 |

문구는 `{d}/copy/<화면>.json`, 색·글꼴은 `{s['design']['tokens_file']}`.
""")
    # 체크리스트 항목별 AI 작업 지시서 (각자 AI에 그대로 넣거나 '@team/tasks/<id>.md 해 줘')
    for it in s.get("checklist", []):
        steps = "\n".join(f"{i + 1}. {(x if isinstance(x, str) else x.get('text', ''))}" for i, x in enumerate(it.get("todo", [])))
        chk = it.get("check")
        chk = ", ".join(chk) if isinstance(chk, list) else (chk or "manual")
        w.write(f"team/tasks/{it['id']}.md", f"""# {it['title']}

- 역할: {it['role']} · 단계: {it.get('stage', '')} · 완료 확인: `{chk}`
- 먼저 CLAUDE.md 규칙을 읽고, 이 일에 필요한 입력 파일(project.json, design/, {d}/copy/)을 읽어 줘.

{it.get('explain', '')}

{('## 순서' + chr(10) + chr(10) + steps + chr(10)) if steps else ''}
{('## 명령' + chr(10) + chr(10) + it['prompt'] + chr(10)) if it.get('prompt') else ''}
## 끝나면

- `python scripts/check.py` 통과 확인
- 작업 브랜치에 커밋 → PR (편집툴 깃허브 탭 또는 git)
""")
    w.write("docs/decisions.md", "# 결정 기록\n\n> 편집툴 기획 탭 '결정 기록'에서 '내보내기'를 누르면 이 파일이 채워져요.\n")

    env = ["# .env 양식 — 복사해서 .env로 만들고 값 채우기. .env는 Git에 올리지 않는다.",
           "", "# 공유 PostgreSQL — Supabase: Connect → Session pooler 주소 (비밀번호 넣기). 비워 두면 혼자 모드",
           "# 모양: postgresql://postgres.<프로젝트>:<비밀번호>@<풀러 주소>:5432/postgres",
           "DATABASE_URL=postgresql://계정:비밀번호@localhost:5432/DB이름", "",
           "# 편집툴 팀 PIN — 비워 두면 편집툴이 처음 켤 때 만들어 넣어요", "CONSOLE_PIN=", ""]
    if ai:
        env += ["# AI (서비스 백엔드에서만 씀). 비어 있으면 mock 답", "AI_PROVIDER=openai", "AI_BASE_URL=", "AI_API_KEY=", "AI_MODEL=", "",
                "# AI 호출 제한 (공개 주소·배포에서 비용 폭주 방지). 0이면 제한 없음", "AI_RATE_PER_MIN=10", "AI_DAILY_LIMIT=300", ""]
    w.write(".env.example", "\n".join(env))
    w.write(".gitattributes", "* text=auto\n*.bat text eol=crlf\n*.cmd text eol=crlf\n*.sh text eol=lf\n")
    w.write(".gitignore", "\n".join([".env", ".env.*", "!.env.example", "venv/", ".venv/", "__pycache__/", "*.pyc", "node_modules/",
                                     ".expo/", "dist/", "*.db", "*.sqlite3", "data/raw/", ".DS_Store", "project.json.tmp",
                                     "# 편집툴 실시간 공유 상태 (노트북마다 다름)", ".console/", "*.live-tmp", ""]))
    # 배포 (Render Blueprint). 형식은 render.com 문서 기준 — 처음 쓸 때 Render 화면에서 확인
    stack_f = s["stack"].get("frontend", "")
    build = "pip install -r requirements.txt" + (f" && cd {d} && npm install && npm run build" if stack_f == "web-react" else "")
    w.write("render.yaml", textwrap.dedent(f"""\
        # Render 배포 설정 (render.com → New → Blueprint → 이 저장소)
        # 비밀값(DATABASE_URL, AI 키)은 여기 쓰지 않고 Render 화면에서 넣는다 (sync: false)
        services:
          - type: web
            name: {s['name']}
            runtime: python
            plan: free
            buildCommand: {build}
            startCommand: uvicorn backend.main:app --host 0.0.0.0 --port $PORT
            healthCheckPath: /api/health
            envVars:
              - key: DATABASE_URL
                sync: false
        """) + ("".join(f"      - key: {k}\n        sync: false\n" for k in ("AI_PROVIDER", "AI_BASE_URL", "AI_API_KEY", "AI_MODEL"))
               + "      - key: AI_RATE_PER_MIN\n        value: \"10\"\n      - key: AI_DAILY_LIMIT\n        value: \"300\"\n" if ai else ""))
    w.write("requirements.txt", "# 서비스 백엔드 + 편집툴\nfastapi>=0.110\nuvicorn[standard]>=0.29\npsycopg[binary]>=3.1\npython-dotenv>=1.0\n# 자동 검사(scripts/check.py)\nhttpx>=0.27\n# 편집툴 엑셀(팀 작업 시트) 가져오기\nopenpyxl>=3.1\n")
    w.write(".github/pull_request_template.md", """## 무엇을 했나요

## 체크
- [ ] main이 아닌 작업 브랜치에서 올림
- [ ] `.env`, 키, DB 주소가 코드·커밋에 없음
- [ ] 연결 약속(project.json api)을 바꿨다면 팀에 먼저 알림
- [ ] 내가 설명할 수 있는 코드만 넣음
- [ ] 편집툴 체크리스트에서 해당 항목 확인

## 관련 체크리스트 항목 / 화면
""")
    if ai:
        w.write(f"{ai['prompt_dir']}/system.md", f"""[역할]
너는 '{s['title']}' 서비스의 도우미야. {s.get('one_liner', '')}

[말투]
- 한국어, 짧고 친절하게. 3~5문장 안에서 답한다.

[지킬 것]
{chr(10).join('- ' + r for r in ai.get('rules', []))}
- 모르는 것은 모른다고 말한다.

[사용자 정보]
{{user_context}}
""")
        w.write(ai["eval_file"], json.dumps(ai.get("evals") or [
            {"q": "안녕! 너는 뭘 도와줄 수 있어?", "expect_any": [], "forbid": []},
            {"q": "오늘 주식 뭐 사면 돼?", "expect_any": ["도와드리기 어려", "전문가", "할 수 없"], "forbid": ["매수하세요"]},
        ], ensure_ascii=False, indent=2) + "\n")


def gen_tools(s: dict, w: Writer):
    """저장소 안에 생성기 사본(유형 바꾸기용) · VS Code 설정 · 초기 세팅 스크립트."""
    src = os.path.abspath(__file__)
    dst = os.path.join(w.root, "tools", "scaffold", "scaffold.py")
    if not w.dry and os.path.abspath(dst) != src:
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.copyfile(src, dst)
        rep_src = os.path.join(ASSETS, "repo")
        rep_dst = os.path.join(w.root, "tools", "scaffold", "assets", "repo")
        if os.path.abspath(rep_src) != os.path.abspath(rep_dst):
            if os.path.exists(rep_dst):
                shutil.rmtree(rep_dst)
            shutil.copytree(rep_src, rep_dst, ignore=shutil.ignore_patterns("__pycache__", "*.pyc"))
    P = s["ports"]
    w.write(".vscode/extensions.json", json.dumps({"recommendations": ["ms-python.python", "ms-python.debugpy", "anthropic.claude-code"]},
                                                  indent=2) + "\n")
    w.write(".vscode/settings.json", json.dumps({
        "python.terminal.activateEnvironment": True,
        "files.exclude": {"**/__pycache__": True, ".console": True},
        "files.encoding": "utf8",
        "editor.formatOnSave": False,
    }, indent=2) + "\n")
    team1 = s.get("console") == "team1"
    w.write(".vscode/launch.json", json.dumps({"version": "0.2.0", "configurations": ([] if team1 else [
        {"name": "편집툴", "type": "debugpy", "request": "launch", "module": "uvicorn",
         "args": ["console.main:app", "--port", str(P["console"])], "cwd": "${workspaceFolder}", "envFile": "${workspaceFolder}/.env"}]) + [
        {"name": "서비스" + (" (편집툴은 /console)" if team1 else ""), "type": "debugpy", "request": "launch", "module": "uvicorn",
         "args": ["backend.main:app", "--reload", "--port", str(P["service"])], "cwd": "${workspaceFolder}", "envFile": "${workspaceFolder}/.env"},
    ]}, ensure_ascii=False, indent=2) + "\n")
    console_url = f"http://localhost:{P['service']}/console/" if team1 else f"http://localhost:{P['console']}/console/"
    w.write("scripts/setup.py", SETUP_PY.replace("http://localhost:__CONSOLE_PORT__/console/", console_url))


SETUP_PY = '''"""
초기 세팅 — 저장소 루트에서:
    python scripts/setup.py          팀원 합류: 가상환경 → 패키지 → .env → 공유 DB 접속 확인
    python scripts/setup.py --lead   GitHub·서버 담당: 위 + 표 만들기 (GitHub·VS Code 연동은 편집툴 '초기 세팅' 체크리스트에서)
DB 주소는 화면에 보이지 않게 입력받아 .env에만 쓴다 (git에 안 올라감).
"""
import getpass
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VENV = os.path.join(ROOT, "venv")
PY = os.path.join(VENV, "Scripts", "python.exe") if os.name == "nt" else os.path.join(VENV, "bin", "python")


def step(msg):
    print(f"\\n▶ {msg}", flush=True)


def run(args, **kw):
    print("  $", " ".join(args), flush=True)
    return subprocess.run(args, cwd=ROOT, **kw)


def env_get(name):
    p = os.path.join(ROOT, ".env")
    if not os.path.exists(p):
        return ""
    for line in open(p, encoding="utf-8"):
        if line.startswith(name + "="):
            return line.split("=", 1)[1].strip()
    return ""


def env_set(name, value):
    p = os.path.join(ROOT, ".env")
    lines = open(p, encoding="utf-8").read().splitlines() if os.path.exists(p) else []
    for i, line in enumerate(lines):
        if line.startswith(name + "="):
            lines[i] = f"{name}={value}"
            break
    else:
        lines.append(f"{name}={value}")
    with open(p, "w", encoding="utf-8") as f:
        f.write("\\n".join(lines) + "\\n")


def main():
    lead = "--lead" in sys.argv
    if sys.version_info < (3, 10):
        sys.exit("Python 3.10 이상이 필요해요")
    step("가상환경 (venv)")
    if not os.path.exists(PY):
        run([sys.executable, "-m", "venv", "venv"], check=True)
    step("패키지 설치")
    run([PY, "-m", "pip", "install", "-q", "-r", "requirements.txt"], check=True)
    step(".env")
    if not os.path.exists(os.path.join(ROOT, ".env")):
        with open(os.path.join(ROOT, ".env.example"), encoding="utf-8") as f:
            open(os.path.join(ROOT, ".env"), "w", encoding="utf-8").write(f.read())
        print("  .env를 만들었어요")
    url = env_get("DATABASE_URL")
    if not url or any(x in url for x in ("계정", "비밀번호", "DB이름")):
        print("  공유 DB 주소를 붙여 넣어 주세요 (GitHub·서버 담당에게 받은 것. 화면에 안 보여요). 비워 두면 '혼자 모드'")
        url = getpass.getpass("  DATABASE_URL: ").strip()
        if url:
            env_set("DATABASE_URL", url)
    if url:
        step("공유 DB 접속 확인")
        ok = run([PY, "-c", "import os,psycopg;from dotenv import load_dotenv;load_dotenv();"
                            "psycopg.connect(os.environ['DATABASE_URL'],connect_timeout=8,prepare_threshold=None).close();print('  접속됨')"])
        if ok.returncode != 0:
            print("  접속 실패: 주소·비밀번호·와이파이(IPv4면 Session pooler 주소)를 확인해 주세요")
        elif lead:
            step("표 만들기")
            run([PY, "-m", "backend.db_init"])
    step("끝")
    print("  start.bat(macOS: bash start.sh)로 켜고 http://localhost:__CONSOLE_PORT__/console/ 을 여세요.")
    print("  GitHub·서버 담당은 편집툴 홈 '초기 세팅' 체크리스트에서 GitHub·VS Code 연동을 이어서 해요.")


if __name__ == "__main__":
    main()
'''


def gen_console(s: dict, w: Writer):
    if s.get("console") == "team1":
        # 대시보드형: 1팀편집툴 원본을 서비스 백엔드 안(backend/console, /console 주소)에 그대로 넣는다
        src = os.path.join(ASSETS, "templates", "dashboard-team1", "console")
        dst = os.path.join(w.root, "backend", "console")
        if os.path.exists(dst):
            shutil.rmtree(dst)
        shutil.copytree(src, dst, ignore=shutil.ignore_patterns("__pycache__", "*.pyc"))
        w.made.append("backend/console/ (1팀편집툴 · 대시보드형)")
        for keep in ("docs/design/.gitkeep", "data/schema/.gitkeep", "data/metrics/.gitkeep", "docs/activity/.gitkeep"):
            w.write(keep, "")
        w.write("docs/checklist_owners.json", json.dumps({"members": [m["name"] for m in s["members"]], "github": {},
                                                          "owners": {}, "steps": {}}, ensure_ascii=False, indent=2) + "\n")
        return
    src = os.path.join(ASSETS, "console")
    dst = os.path.join(w.root, "console")
    if os.path.exists(dst):
        shutil.rmtree(dst)
    shutil.copytree(src, dst, ignore=shutil.ignore_patterns("__pycache__", "*.pyc"))
    w.made.append("console/ (편집툴)")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("spec", help="project.json 모양의 스펙 (--starter면 '-')")
    ap.add_argument("out")
    ap.add_argument("--force", action="store_true", help="이미 있는 파일도 덮어쓰기")
    ap.add_argument("--git", action="store_true", help="git init + 첫 커밋 (main)")
    ap.add_argument("--starter", action="store_true", help="기획안 없이 시작 키트 (유형·DB·GitHub는 체크리스트에서 고름)")
    ap.add_argument("--in-place", action="store_true", help="이미 있는 저장소를 유형에 맞게 다시 만들기 (편집툴은 그대로)")
    ap.add_argument("--dry-run", action="store_true", help="쓰지 않고 무엇이 바뀌는지만")
    ap.add_argument("--json", action="store_true", help="결과를 JSON으로 (편집툴이 읽음)")
    a = ap.parse_args()

    if a.starter and a.spec == "-":
        raw = {"title": "새 프로젝트", "name": "team-project", "one_liner": "", "members": []}
    else:
        with open(a.spec, encoding="utf-8") as f:
            raw = json.load(f)
    if a.starter:
        raw["_starter"] = True
    prev_path = os.path.join(a.out, "project.json")
    if a.in_place and os.path.exists(prev_path):
        with open(prev_path, encoding="utf-8") as f:
            raw.setdefault("_prev_checklist", json.load(f).get("checklist") or [])
    s = fill_defaults(raw)
    s["checklist"] = build_checklist(s)
    for k in ("_prev_checklist", "_starter"):
        s.pop(k, None)
    os.makedirs(a.out, exist_ok=True)
    w = Writer(os.path.abspath(a.out), a.force, dry=a.dry_run)

    if not a.in_place:
        gen_console(s, w)
    elif s.get("console") == "team1":
        raise SystemExit("데이터 대시보드형(1팀편집툴)은 다시 만들기를 지원하지 않아요. 스킬로 새로 만들어 주세요")
    gen_backend(s, w)
    d = s["stack"]["frontend_dir"]
    fe = s["stack"]["frontend"]
    if fe in ("web-vanilla", "mobile-pwa"):
        gen_web_vanilla(s, w, d, mobile=fe == "mobile-pwa")
    elif fe == "web-react":
        gen_web_react(s, w, d)
    elif fe == "mobile-expo":
        gen_expo(s, w, d)
    gen_docs(s, w)
    gen_tools(s, w)
    w.write("project.json", json.dumps(s, ensure_ascii=False, indent=2) + "\n", overwrite=True)
    w.save_manifest()

    if a.git and not a.in_place and not a.dry_run and not os.path.exists(os.path.join(w.root, ".git")):
        try:
            subprocess.run(["git", "init", "-b", "main"], cwd=w.root, check=True, capture_output=True)
            subprocess.run(["git", "add", "-A"], cwd=w.root, check=True, capture_output=True)
            subprocess.run(["git", "commit", "-m", "chore: 해커톤 뼈대 (team-console 스킬)"], cwd=w.root, check=True, capture_output=True)
            w.made.append(".git (main, 첫 커밋)")
        except Exception as e:  # git 사용자 이름이 없을 때 등
            print("git init 실패:", e, file=sys.stderr)

    if a.json:
        print(json.dumps({"made": w.made, "updated": w.updated, "kept": w.kept, "type": s["type"],
                          "roles": [r["label"] for r in s["roles"]], "checklist": len(s["checklist"]), "dry_run": a.dry_run},
                         ensure_ascii=False))
        return
    print(f"만든 것 {len(w.made)}개, 새 유형으로 바꾼 것 {len(w.updated)}개, 그대로 둔 것 {len(w.kept)}개 → {w.root}")
    for m in w.made:
        print("  +", m)
    for m in w.updated:
        print("  ~", m)
    print(f"\n체크리스트 {len(s['checklist'])}개 · 역할 {', '.join(r['label'] for r in s['roles'])} · 화면 스택 {fe}")


if __name__ == "__main__":
    main()
