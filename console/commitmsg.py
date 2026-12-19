"""
커밋 메시지 자동 작성 — 깃허브 탭 '자동 작성' 버튼.

AI를 부르지 않고, 이미 있는 정보만 모아 규칙으로 쓴다 (편집툴은 AI를 직접 부르지 않는다).
  1) 지금 브랜치 → 그 브랜치를 쓰는 체크리스트 항목 (항목의 branch 칸)
  2) 고른 파일 → 무엇을 바꿨는지 (API·화면·문구·DB 표·AI 프롬프트·기획 문서·디자인 …), 늘고 준 줄 수
  3) 편집툴 작업 이력 → 마지막 커밋 뒤에 '내'가 편집툴에서 한 일 (console.activity, git 기록은 뺌)
결과는 입력칸에 채우기만 한다. 사람이 읽고 고친 뒤 '기록(커밋)'을 누른다.
"""
from __future__ import annotations

import datetime as dt
import os
import re

from . import checks, config, gitops, store

KINDS = ("feat", "fix", "design", "data", "ai", "docs", "chore")
SUBJECT_MAX = 72


def _names(spec: dict) -> tuple[dict, dict]:
    screens = {s["id"]: f'{s.get("code") or s["id"].upper()} {s.get("name", "")}'.strip() for s in spec.get("screens", [])}
    apis = {a["id"]: a["id"] for a in spec.get("api", [])}
    return screens, apis


def _area(path: str, screens: dict, apis: dict) -> tuple[str, str, str]:
    """(묶음 이름, 대상, 커밋 종류 추정)"""
    p = path.replace("\\", "/")
    stem = os.path.splitext(os.path.basename(p))[0]
    rules = [
        (r"^backend/routes/(?!_)", "API", apis.get(stem, stem), "feat"),
        (r"^backend/ai_client\.py$", "AI 연결", "ai_client", "ai"),
        (r"^backend/", "백엔드", stem, "feat"),
        (r"^frontend/screens/", "화면", screens.get(stem, stem), "feat"),
        (r"^frontend/copy/", "화면 문구", screens.get(stem, stem), "design"),
        (r"^frontend/components/", "컴포넌트", stem, "design"),
        (r"^frontend/assets/", "이미지", os.path.basename(p), "design"),
        (r"^frontend/", "프론트", os.path.basename(p), "feat"),
        (r"^design/screens/", "화면 시안", screens.get(stem, stem), "design"),
        (r"^design/feedback/", "그리기 피드백", stem, "design"),
        (r"^design/", "디자인", os.path.basename(p), "design"),
        (r"^db/", "DB 표", stem, "data"),
        (r"^ai/prompts/", "AI 프롬프트", stem, "ai"),
        (r"^ai/evals", "AI 평가", stem, "ai"),
        (r"^ai/", "AI", stem, "ai"),
        (r"^docs/spec/", "기획 문서", stem, "docs"),
        (r"^docs/", "문서", stem, "docs"),
        (r"^team/tasks/", "AI 지시서", stem, "docs"),
        (r"^console/", "편집툴", os.path.basename(p), "chore"),
        (r"^(scripts|tools|\.github)/", "도구", os.path.basename(p), "chore"),
        (r"^project\.json$", "프로젝트 설정", "project.json", "chore"),
        (r"^(README|CLAUDE)\.md$", "문서", os.path.basename(p), "docs"),
    ]
    for rx, group, target, kind in rules:
        if re.search(rx, p):
            return group, target, kind
    return "기타", os.path.basename(p), "chore"


def _numstat(paths: list[str], untracked: set[str]) -> tuple[int, int]:
    add = dele = 0
    tracked = [p for p in paths if p not in untracked]
    if tracked:
        out = gitops.run(["diff", "HEAD", "--numstat", "--", *tracked], [], check=False)
        for line in out.splitlines():
            a, d, *_ = (line.split("\t") + ["0", "0"])[:3]
            add += int(a) if a.isdigit() else 0
            dele += int(d) if d.isdigit() else 0
    for p in paths:
        if p in untracked:
            try:
                with open(os.path.join(config.ROOT, p), "rb") as f:
                    add += f.read(2_000_000).count(b"\n")
            except OSError:
                pass
    return add, dele


def _last_commit_at() -> dt.datetime | None:
    out = gitops.run(["log", "-1", "--format=%cI"], [], check=False).strip()
    try:
        return dt.datetime.fromisoformat(out) if out else None
    except ValueError:
        return None


def _my_activity(member: str | None, since: dt.datetime | None) -> list[str]:
    if not member:
        return []
    try:
        rows = store.activity(limit=60, member=member)
    except Exception:
        return []
    seen, out = set(), []
    for r in reversed(rows):   # 오래된 것부터
        at = r.get("at")
        if since and at and at <= since:
            continue
        if r.get("kind") in ("git", "presence"):
            continue
        t = re.sub(r"\s+", " ", str(r.get("text", ""))).strip()
        if t and t not in seen:
            seen.add(t)
            out.append(t)
    return out[-6:]


def _join(items: list[str], n: int = 3) -> str:
    items = list(dict.fromkeys(items))
    return "·".join(items[:n]) + (f" 외 {len(items) - n}개" if len(items) > n else "")


def suggest(paths: list[str], member: str | None = None) -> dict:
    st = gitops.status()
    files = {f["path"]: f for f in st["files"]}
    paths = [p for p in (paths or list(files)) if p in files and not files[p].get("blocked")]
    if not paths:
        raise gitops.GitError("기록할 파일을 골라 주세요 (바뀐 파일 목록에서 체크)")
    spec = config.load_spec()
    screens, apis = _names(spec)
    branch = st["branch"]

    # 1) 브랜치 ↔ 체크리스트 항목
    item = None
    try:
        for it in checks.items():
            if it.get("branch") and it["branch"] == branch:
                item = it
                break
    except Exception:
        pass

    # 2) 파일 묶기
    groups: dict[str, list[str]] = {}
    kinds: dict[str, int] = {}
    deleted, created = [], []
    for p in paths:
        g, target, k = _area(p, screens, apis)
        groups.setdefault(g, []).append(target)
        kinds[k] = kinds.get(k, 0) + 1
        if files[p]["kind"] == "지움":
            deleted.append(p)
        elif files[p]["kind"] == "새 파일":
            created.append(p)
    untracked = {p for p in paths if files[p]["kind"] == "새 파일"}
    add, dele = _numstat(paths, untracked)

    # 커밋 종류: 브랜치 앞머리(feat/…) → 없으면 파일로 추정
    head = branch.split("/", 1)[0] if "/" in branch else ""
    kind = head if head in KINDS else max(kinds, key=kinds.get)

    # 3) 제목
    if item:
        subject = f"{kind}: " + re.sub(r"\s*\([^)]*\)\s*$", "", item["title"]).strip()
    else:
        parts = [f"{g} {_join(t, 2)}" for g, t in sorted(groups.items(), key=lambda x: -len(x[1]))]
        verb = "추가" if len(created) == len(paths) else ("정리" if len(deleted) == len(paths) else "수정")
        subject = f"{kind}: {_join(parts, 2)} {verb}"
    if len(subject) > SUBJECT_MAX:
        subject = subject[: SUBJECT_MAX - 1].rstrip() + "…"

    # 4) 본문
    body = []
    if item:
        body.append(f"체크리스트: {item['title']} ({item['id']})")
    body.append(f"바꾼 곳 (파일 {len(paths)}개, +{add} -{dele}):")
    for g, t in sorted(groups.items(), key=lambda x: -len(x[1])):
        body.append(f"- {g}: {_join(t, 4)}")
    acts = _my_activity(member, _last_commit_at())
    if acts:
        body.append("편집툴 작업 이력:")
        body += [f"- {a[:90]}" for a in acts]
    message = subject + "\n\n" + "\n".join(body)
    return {"subject": subject, "body": "\n".join(body), "message": message, "kind": kind,
            "item": {"id": item["id"], "title": item["title"]} if item else None,
            "stats": {"files": len(paths), "add": add, "del": dele}, "activity": acts}
