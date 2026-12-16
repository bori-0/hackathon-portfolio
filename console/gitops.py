"""
깃허브 버튼 — 기록(commit) · 업로드(push) · 불러오기(pull) · 브랜치 · PR 목록.
편집툴을 켠 컴퓨터(팀 서버)의 git 명령을 실제로 실행한다. 그래서 팀 서버 컴퓨터에서 연 화면에서만 쓸 수 있다.

팀 규칙을 버튼이 대신 지킨다
  - main(master)에서는 기록·업로드를 막는다 → 기능 브랜치(feat/…, fix/…, docs/…)를 먼저 만든다. 병합 버튼은 없다 (병합 담당이 GitHub에서).
  - .env 같은 비밀 파일, 가상환경, DB·큰 데이터 파일은 고를 수 없다. 파일 내용에 비밀번호가 든 DB 주소·토큰이 보이면 막는다.
  - 'git add .'처럼 모두 올리지 않는다. 고른 파일만 기록한다.
  - 강제 업로드(force push)는 없다. 불러오기는 --ff-only라서 충돌이 나면 아무것도 바꾸지 않고 멈춘다.
GitHub 로그인은 이 컴퓨터의 git 설정(자격 증명 관리자)과 gh CLI를 그대로 쓴다.
"""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import threading
import time

from .config import ROOT

PROTECTED = {"main", "master"}
LOCK = threading.Lock()
BRANCH_RE = re.compile(r"^(feat|fix|docs|design|data|ai|chore|refactor|test)/[a-z0-9][a-z0-9._-]{0,50}$")
MAX_FILE = 5 * 1024 * 1024
BLOCK_PATHS = [
    (re.compile(r"(^|/)\.env($|\.)(?!example$)"), "비밀값 파일(.env)은 올리지 않아요"),
    (re.compile(r"(^|/)\.?venv/|(^|/)node_modules/"), "설치 폴더(venv, node_modules)는 올리지 않아요"),
    (re.compile(r"\.(db|sqlite3?|parquet|zip|pkl|dump)$", re.I), "DB 파일·큰 데이터 파일은 올리지 않아요"),
    (re.compile(r"(^|/)data/(raw|source|processed)/"), "원본 데이터 파일은 올리지 않아요"),
    (re.compile(r"(^|/)__pycache__/|\.pyc$|(^|/)\.expo/"), "임시 파일이에요"),
]
SECRET_RES = [
    (re.compile(r"postgres(?:ql)?://[^\s:/@]+:[^\s@<]+@"), "DB 접속 주소(비밀번호 포함)"),
    (re.compile(r"\b(?:ghp_|github_pat_|sk-ant-|sk-)[A-Za-z0-9_\-]{20,}"), "토큰처럼 보이는 값"),
    (re.compile(r"(?i)\b(?:API_KEY|AI_API_KEY|PASSWORD|SECRET|TOKEN|CONSOLE_PIN)\s*=\s*['\"]?[^\s'\"#{}]{6,}"), "비밀값 대입"),
]
KIND = {"M": "고침", "A": "새 파일", "D": "지움", "R": "이름 바꿈", "C": "복사", "T": "종류 바뀜", "U": "충돌"}


class GitError(Exception):
    def __init__(self, message: str, log: list | None = None):
        super().__init__(message)
        self.log = log or []


def _clean(text: str) -> str:
    return re.sub(r"(https?://)[^/\s@]+@", r"\1***@", text or "").strip()


def run(args: list[str], log: list, timeout: int = 30, check: bool = True) -> str:
    env = {**os.environ, "GIT_TERMINAL_PROMPT": "0", "GCM_INTERACTIVE": "never"}
    try:
        p = subprocess.run(["git", "-c", "core.quotepath=false", *args], cwd=ROOT, capture_output=True,
                           text=True, encoding="utf-8", errors="replace", timeout=timeout, env=env)
    except subprocess.TimeoutExpired:
        log.append({"cmd": "git " + " ".join(args), "out": f"{timeout}초가 지나 멈췄어요", "ok": False})
        raise GitError("git이 제때 끝나지 않았어요. 인터넷 연결이나 GitHub 로그인을 확인해 주세요", log)
    except FileNotFoundError:
        raise GitError("이 컴퓨터에서 git을 찾지 못했어요. Git을 설치해 주세요", log)
    out = _clean((p.stdout or "") + ("\n" if p.stdout and p.stderr else "") + (p.stderr or ""))
    shown = " ".join(["git", *[(f'"{a}"' if " " in a else a) for a in args]])
    log.append({"cmd": shown, "out": out, "ok": p.returncode == 0})
    if check and p.returncode != 0:
        raise GitError(_explain(out), log)
    return p.stdout


def _explain(out: str) -> str:
    o = out.lower()
    if "author identity unknown" in o or "unable to auto-detect email" in o or "please tell me who you are" in o:
        return ("이 노트북에 git 이름·이메일이 아직 없어요. 터미널에서 한 번만 실행해 주세요: "
                'git config --global user.name "내 이름" · git config --global user.email "GitHub 이메일" '
                "(이메일 비공개면 GitHub → Settings → Emails의 ...@users.noreply.github.com). 그다음 다시 기록하세요")
    if "not a git repository" in o:
        return "이 폴더는 아직 git 저장소가 아니에요. 'git init' 후 GitHub 저장소를 연결해 주세요 (README 참고)"
    if "could not read username" in o or "authentication failed" in o or "terminal prompts disabled" in o:
        return "GitHub 로그인이 필요해요. 터미널에서 'gh auth login' 또는 'git push'를 한 번 직접 해 주세요"
    if "not possible to fast-forward" in o or "diverg" in o:
        return "내 기록과 GitHub 기록이 서로 달라져서 자동으로 합칠 수 없어요 (아무것도 바뀌지 않았어요). 병합 담당에게 도움을 요청해 주세요"
    if "would be overwritten" in o:
        return "아직 기록하지 않은 변경이 덮어써질 수 있어서 멈췄어요. 먼저 기록(커밋)해 주세요"
    if "rejected" in o:
        return "GitHub에 아직 안 받은 기록이 있어요. 먼저 '불러오기'를 눌러 주세요"
    if "no upstream" in o or "no tracking information" in o:
        return "이 브랜치는 아직 GitHub에 없어요. 먼저 '업로드'를 눌러 주세요"
    if "could not resolve host" in o or "unable to access" in o:
        return "GitHub에 연결하지 못했어요. 인터넷 연결을 확인해 주세요"
    if "already exists" in o:
        return "같은 이름의 브랜치가 이미 있어요"
    if "nothing to commit" in o:
        return "기록할 변경이 없어요"
    if "conflict" in o:
        return "충돌이 났어요. 병합 담당에게 도움을 요청해 주세요"
    return "git 명령이 실패했어요. 아래 터미널 결과를 확인해 주세요"


def blocked(path: str) -> str | None:
    p = path.replace("\\", "/")
    for rx, why in BLOCK_PATHS:
        if rx.search(p):
            return why
    full = os.path.join(ROOT, p)
    if os.path.isfile(full):
        if os.path.getsize(full) > MAX_FILE:
            return "5MB가 넘는 큰 파일이에요"
        try:
            with open(full, encoding="utf-8", errors="ignore") as f:
                text = f.read(MAX_FILE)
        except OSError:
            return None
        if p.endswith(".env.example"):
            return None
        for rx, what in SECRET_RES:
            m = rx.search(text)
            if m:
                line = text.count("\n", 0, m.start()) + 1
                return f"{line}번째 줄에 {what}가 보여요. .env로 옮기고 환경변수로 읽어 주세요"
    return None


def status(fetch: bool = False) -> dict:
    log: list = []
    fetch_error = None
    if fetch:
        try:
            run(["fetch", "--prune", "origin"], log, timeout=40)
        except GitError as e:
            fetch_error = str(e)
    raw = run(["status", "--porcelain=v2", "--branch", "-z", "--untracked-files=all"], log)
    head, upstream, ahead, behind, files = "", None, 0, 0, []
    parts = raw.split("\0")
    i = 0
    while i < len(parts):
        e = parts[i]
        i += 1
        if not e:
            continue
        if e.startswith("# branch.head "):
            head = e[14:]
        elif e.startswith("# branch.upstream "):
            upstream = e[18:]
        elif e.startswith("# branch.ab "):
            a, b = e[12:].split()
            ahead, behind = int(a), -int(b)
        elif e[0] in "12u":
            f = e.split(" ")
            n = {"1": 8, "2": 9, "u": 10}[e[0]]
            path = " ".join(f[n:])
            if e[0] == "2":
                i += 1
            xy = f[1]
            code = "U" if e[0] == "u" else (xy[1] if xy[1] != "." else xy[0])
            files.append({"path": path, "kind": KIND.get(code, code)})
        elif e[0] == "?":
            files.append({"path": e[2:], "kind": "새 파일"})
    from . import live
    shared = live.enabled()
    for f in files:
        f["blocked"] = None if f["kind"] == "지움" else blocked(f["path"])
        f["live"] = bool(shared and live.is_live(f["path"]))
    commits = []
    for line in run(["log", "-10", "--format=%h%x1f%s%x1f%an%x1f%ar"], log, check=False).splitlines():
        h, s, a, r = (line.split("\x1f") + ["", "", "", ""])[:4]
        commits.append({"hash": h, "subject": s, "author": a, "when": r})
    branches = [b for b in run(["branch", "--format=%(refname:short)"], log, check=False).splitlines() if b]
    main_behind = 0
    main_ref = next((r for r in ("origin/main", "origin/master") if run(["rev-parse", "--verify", "-q", r], log, check=False).strip()), None)
    if main_ref:
        cnt = run(["rev-list", "--count", f"HEAD..{main_ref}"], log, check=False).strip()
        main_behind = int(cnt) if cnt.isdigit() else 0
    return {"branch": head, "upstream": upstream, "ahead": ahead, "behind": behind, "main_behind": main_behind,
            "protected": head in PROTECTED, "files": files, "commits": commits, "branches": branches,
            "pr_url": pr_url(head, log) if head not in PROTECTED and upstream else None,
            "fetch_error": fetch_error, "log": log}


def pr_url(branch: str, log: list) -> str | None:
    url = run(["remote", "get-url", "origin"], log, check=False).strip()
    m = re.search(r"github\.com[:/]([^/]+)/([^/\s]+?)(?:\.git)?$", url)
    return f"https://github.com/{m.group(1)}/{m.group(2)}/compare/main...{branch}?expand=1" if m else None


def diff(path: str) -> dict:
    log: list = []
    out = run(["diff", "--", path], log, check=False)
    if not out and os.path.isfile(os.path.join(ROOT, path)):
        with open(os.path.join(ROOT, path), encoding="utf-8", errors="replace") as f:
            out = "(새 파일)\n" + f.read(20000)
    return {"path": path, "diff": out[:40000]}


def commit(paths: list[str], message: str, allow_main: bool = False) -> dict:
    """allow_main: GitHub·서버 담당이 'main 편집'으로 기록할 때만 True (main.py가 담당인지 확인)."""
    log: list = []
    with LOCK:
        st = status()
        if st["protected"] and not allow_main:
            raise GitError("main 브랜치에서는 기록하지 않아요. 아래 '새 브랜치'로 작업 브랜치를 먼저 만들어 주세요 (main 편집은 GitHub·서버 담당만)")
        if not message.strip():
            raise GitError("무엇을 했는지 한 줄 메시지를 적어 주세요")
        known = {f["path"]: f for f in st["files"]}
        for p in paths:
            if p not in known:
                raise GitError(f"{p}: 변경된 파일 목록에 없어요")
            if known[p]["blocked"]:
                raise GitError(f"{p}: {known[p]['blocked']}")
        if not paths:
            raise GitError("기록할 파일을 골라 주세요")
        run(["add", "--", *paths], log)
        run(["commit", "-m", message.strip(), "--", *paths], log)
    return {"ok": True, "log": log}


def push(allow_main: bool = False) -> dict:
    log: list = []
    with LOCK:
        head = run(["rev-parse", "--abbrev-ref", "HEAD"], log).strip()
        if head in PROTECTED and not allow_main:
            raise GitError("main에는 바로 올리지 않아요. 작업 브랜치에서 업로드한 뒤 PR을 열어 주세요 (main 편집은 GitHub·서버 담당만)", log)
        run(["push", "-u", "origin", head], log, timeout=60)
        return {"ok": True, "log": log, "pr_url": pr_url(head, log)}


def pull() -> dict:
    log: list = []
    with LOCK:
        run(["pull", "--ff-only"], log, timeout=60)
    return {"ok": True, "log": log}


def update_from_main() -> dict:
    """작업 브랜치에 최신 main 받기 (merge, 충돌 나면 되돌림)."""
    log: list = []
    with LOCK:
        run(["fetch", "origin"], log, timeout=40)
        head = run(["rev-parse", "--abbrev-ref", "HEAD"], log).strip()
        if head in PROTECTED:
            run(["pull", "--ff-only"], log, timeout=60)
        else:
            try:
                run(["merge", "--no-edit", "origin/main"], log, timeout=60)
            except GitError:
                run(["merge", "--abort"], log, check=False)
                raise GitError("최신 main과 내 작업이 같은 곳을 고쳐서 자동으로 합치지 못했어요 (원래대로 되돌렸어요)", log)
    return {"ok": True, "log": log}


def new_branch(name: str) -> dict:
    log: list = []
    if not BRANCH_RE.match(name):
        raise GitError("브랜치 이름은 '종류/내용' 모양이에요. 예: feat/chat-api, fix/login-error, design/tokens")
    with LOCK:
        run(["switch", "-c", name], log)
    return {"ok": True, "log": log}


def switch(name: str) -> dict:
    log: list = []
    with LOCK:
        run(["switch", name], log)
    return {"ok": True, "log": log}


def authors() -> list[str]:
    out = run(["log", "--format=%an", "-300"], [], check=False)
    seen: list[str] = []
    for a in out.splitlines():
        if a and a not in seen:
            seen.append(a)
    return seen


# ---------------------------------------------------------------- GitHub (gh CLI)
_PR_CACHE: dict = {"at": 0.0, "data": None}


def gh_available() -> bool:
    return shutil.which("gh") is not None


def gh_login() -> str | None:
    if not gh_available():
        return None
    try:
        p = subprocess.run(["gh", "api", "user", "--jq", ".login"], cwd=ROOT, capture_output=True, text=True,
                           encoding="utf-8", errors="replace", timeout=10)
        return p.stdout.strip() or None if p.returncode == 0 else None
    except Exception:
        return None


def pr_create(title: str, body: str) -> dict:
    """지금 브랜치를 올리고(필요하면) main으로 PR을 만든다 — GitHub 페이지를 거치지 않는 원클릭."""
    log: list = []
    if not gh_login():
        raise GitError("PR 원클릭은 GitHub CLI 로그인이 필요해요 (터미널에서 gh auth login). 그 전에는 'GitHub에서 PR 열기' 링크를 써요")
    with LOCK:
        head = run(["rev-parse", "--abbrev-ref", "HEAD"], log).strip()
        if head in PROTECTED:
            raise GitError("작업 브랜치에서 눌러 주세요 (main → main PR은 없어요)")
        if not title.strip():
            raise GitError("PR 제목을 적어 주세요")
        run(["push", "-u", "origin", head], log, timeout=60)
        p = subprocess.run(["gh", "pr", "create", "--base", "main", "--head", head, "--title", title.strip()[:200], "--body-file", "-"],
                           cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=40, input=body or "")
        out = (p.stdout + p.stderr).strip()
        log.append({"cmd": f"gh pr create --base main --head {head}", "out": _clean(out), "ok": p.returncode == 0})
        if p.returncode != 0:
            m = re.search(r"https://github\.com/\S+/pull/\d+", out)
            if "already exists" in out and m:
                return {"ok": True, "url": m.group(0), "existing": True, "log": log}
            raise GitError("PR 만들기 실패: " + _clean(out)[:300], log)
    _PR_CACHE["data"] = None
    m = re.search(r"https://github\.com/\S+/pull/\d+", p.stdout)
    return {"ok": True, "url": m.group(0) if m else None, "log": log}


def pr_merge(number: int, method: str = "squash") -> dict:
    """PR 병합 (GitHub·서버 담당). 자동 검사가 실패 중이면 GitHub가 거절한다."""
    log: list = []
    if not gh_login():
        raise GitError("병합은 GitHub CLI 로그인이 필요해요 (gh auth login)")
    if method not in ("squash", "merge", "rebase"):
        raise GitError("병합 방식은 squash / merge / rebase")
    p = subprocess.run(["gh", "pr", "merge", str(int(number)), f"--{method}", "--delete-branch"], cwd=ROOT, capture_output=True,
                       text=True, encoding="utf-8", errors="replace", timeout=60)
    out = (p.stdout + p.stderr).strip()
    log.append({"cmd": f"gh pr merge {int(number)} --{method} --delete-branch", "out": _clean(out), "ok": p.returncode == 0})
    if p.returncode != 0:
        raise GitError("병합 실패: " + _clean(out)[:300], log)
    _PR_CACHE["data"] = None
    return {"ok": True, "log": log}


def prs(force: bool = False) -> list[dict] | None:
    """PR 목록 (2분 캐시). gh가 없거나 로그인 안 됐으면 None."""
    if not gh_available():
        return None
    if not force and _PR_CACHE["data"] is not None and time.time() - _PR_CACHE["at"] < 120:
        return _PR_CACHE["data"]
    try:
        p = subprocess.run(["gh", "pr", "list", "--state", "all", "--limit", "100", "--json",
                            "number,title,headRefName,state,mergedAt,url,author,statusCheckRollup,mergeable"], cwd=ROOT, capture_output=True,
                           text=True, encoding="utf-8", errors="replace", timeout=20)
        data = json.loads(p.stdout) if p.returncode == 0 and p.stdout.strip() else []
    except Exception:
        data = []
    for p in data:   # 자동 검사(GitHub Actions) 결과 요약: ok / fail / running / None
        runs = p.pop("statusCheckRollup", None) or []
        states = [(r.get("conclusion") or r.get("state") or r.get("status") or "").upper() for r in runs]
        if not states:
            p["checks"] = None
        elif any(x in ("FAILURE", "ERROR", "CANCELLED", "TIMED_OUT") for x in states):
            p["checks"] = "fail"
        elif all(x in ("SUCCESS", "NEUTRAL", "SKIPPED") for x in states):
            p["checks"] = "ok"
        else:
            p["checks"] = "running"
    _PR_CACHE.update(at=time.time(), data=data)
    return data
