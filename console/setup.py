"""
초기 세팅 버튼들 — 체크리스트 '초기 세팅' 항목(GitHub·서버 담당)에서 쓴다. localhost 화면에서만.

  DB:      주소 넣기(.env에만) · 연결 확인 · 표 만들기
  GitHub:  로그인 확인 · 비공개 저장소 만들기(gh) · 이미 있는 저장소 연결 · main 첫 기록·업로드(아직 GitHub에 main이 없을 때만) · main 보호
  공유:    안내 문구 · 팀원 초대(gh)
  유형:    드롭다운으로 유형을 바꾸면 tools/scaffold로 다시 만들기 (미리보기 → 확인 → 없는 파일·안 고친 뼈대만)

DB 주소·비밀번호는 화면·이력·git 어디에도 남기지 않는다.
"""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

from . import config, gitops, store

GITHUB_RE = re.compile(r"^(https://github\.com/|git@github\.com:)([\w.-]+)/([\w.-]+?)(\.git)?/?$")


def _run(args: list[str], timeout: int = 60, inp: str | None = None) -> subprocess.CompletedProcess:
    return subprocess.run(args, cwd=config.ROOT, capture_output=True, text=True, timeout=timeout, input=inp,
                           encoding="utf-8", errors="replace", env={**os.environ, "GIT_TERMINAL_PROMPT": "0", "GH_PROMPT_DISABLED": "1"})


def _git(*args, timeout=30) -> subprocess.CompletedProcess:
    return _run(["git", "-c", "core.quotepath=false", *args], timeout=timeout)


def _origin() -> str:
    r = _git("remote", "get-url", "origin")
    return r.stdout.strip() if r.returncode == 0 else ""


def _owner_repo() -> tuple[str, str] | None:
    m = GITHUB_RE.match(_origin())
    return (m.group(2), m.group(3)) if m else None


def _gh() -> str | None:
    return shutil.which("gh")


# ------------------------------------------------------------------ 자동 확인 (checks.py가 부름)
def probe(kind: str, arg: str) -> tuple[bool | None, str]:
    try:
        if kind == "db" and arg == "ok":
            store.q("SELECT 1")
            return True, "공유 DB 접속됨"
        if kind == "db" and arg == "tables":
            want = [t["name"] for t in (config.load_spec().get("db") or {}).get("tables", [])]
            have = {r["table_name"] for r in store.q("SELECT table_name FROM information_schema.tables WHERE table_schema='public'")}
            miss = [t for t in want if t not in have]
            return (not miss), ("서비스 표 모두 있음" if not miss else f"없는 표: {', '.join(miss)}")
        if kind == "git" and arg == "origin":
            o = _origin()
            return bool(o), ("GitHub 연결: " + re.sub(r"//[^@/]+@", "//", o)) if o else "원격 저장소(origin) 없음"
        if kind == "git" and arg == "identity":
            name = _git("config", "user.name").stdout.strip()
            mail = _git("config", "user.email").stdout.strip()
            if name and mail:
                return True, f"커밋 이름: {name}"
            miss = " · ".join(x for x, v in (("user.name", name), ("user.email", mail)) if not v)
            return False, f"이 노트북에 git {miss} 없음 → 아래 명령 실행"
        if kind == "git" and arg == "origin-main":
            if not _origin():
                return False, "원격 저장소 없음"
            r = _git("ls-remote", "--heads", "origin", "main", timeout=15)
            if r.returncode != 0:
                return None, "GitHub 확인 실패 (인터넷·로그인)"
            return bool(r.stdout.strip()), ("GitHub에 main 있음" if r.stdout.strip() else "GitHub에 main 없음 (첫 업로드 전)")
        if kind == "git" and arg == "protected":
            orr = _owner_repo()
            if not orr or not _gh():
                return None, "gh 로그인 필요"
            r = _run(["gh", "api", f"repos/{orr[0]}/{orr[1]}/branches/main/protection"], timeout=20)
            return (r.returncode == 0), ("main 보호 켜짐" if r.returncode == 0 else "main 보호 꺼짐 (또는 요금제상 불가)")
        if kind == "vscode" and arg == "claude":
            from . import claude_run
            ok = claude_run.vscode_extension().get("ok")
            return ok, ("Claude Code 확장 있음" if ok else "Claude Code 확장 확인 못함")
        if kind == "team" and arg == "online":
            n = store.q("SELECT count(*) AS n FROM console.presence WHERE at > now() - interval '15 minutes'")[0]["n"]
            return n >= 2, f"편집툴 접속 {n}명"
    except store.DBNotConfigured:
        return False, "공유 DB 주소 없음 (.env)"
    except Exception as e:
        return False, store.mask(str(e)).splitlines()[0][:120] if str(e) else type(e).__name__
    return None, f"모르는 확인: {kind}:{arg}"


# ------------------------------------------------------------------ DB
def db_url(url: str) -> dict:
    url = (url or "").strip()
    if not re.match(r"^postgres(ql)?://\S+$", url):
        raise ValueError("postgresql:// 로 시작하는 주소를 붙여 넣어 주세요 (공백 없이)")
    if "[YOUR-PASSWORD]" in url or "<비밀번호>" in url:
        raise ValueError("주소 안의 [YOUR-PASSWORD] 자리를 실제 비밀번호로 바꿔 주세요")
    if re.search(r"://[^/@]*:\[[^\]@]*\]@", url):
        raise ValueError("비밀번호 앞뒤의 [ ] 괄호는 지우고 넣어 주세요 (Supabase 예시의 [YOUR-PASSWORD]는 괄호까지 바꾸는 자리예요)")
    _env_set("DATABASE_URL", url)
    store._ready.clear()
    store.pool_reset()
    try:
        from . import live
        live._schema_ok.clear()
    except Exception:
        pass
    host = re.sub(r"^.*@", "", url).split("/")[0]
    return {"ok": True, "host": re.sub(r"[^.]+(\.[^.]+\.[^.]+)$", r"•••\1", host)}


def _env_set(name: str, value: str) -> None:
    p = os.path.join(config.ROOT, ".env")
    lines = open(p, encoding="utf-8").read().splitlines() if os.path.exists(p) else []
    for i, line in enumerate(lines):
        if line.startswith(name + "="):
            lines[i] = f"{name}={value}"
            break
    else:
        lines.append(f"{name}={value}")
    tmp = p + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")
    os.replace(tmp, p)


def db_init() -> dict:
    store.ensure()
    from . import live
    live.ensure_schema()
    r = _run([sys.executable, "-m", "backend.db_init"], timeout=120)
    out = store.mask((r.stdout + r.stderr).strip())[-1500:]
    if r.returncode != 0:
        raise ValueError("표 만들기 실패: " + out[-400:])
    return {"ok": True, "log": out}


# ------------------------------------------------------------------ GitHub
def gh_status() -> dict:
    return {"gh": bool(_gh()), "login": gitops.gh_login() if _gh() else None, "origin": re.sub(r"//[^@/]+@", "//", _origin()) or None,
            "branch": gitops.status()["branch"]}


def _ensure_commit() -> None:
    if _git("rev-parse", "--verify", "HEAD").returncode != 0:
        _commit_all("chore: 기본 폴더·파일 (초기 세팅)")


def _commit_all(msg: str) -> list[str]:
    st = gitops.status()
    paths = [f["path"] for f in st["files"] if not f["blocked"]]
    if paths:
        r = _git("add", "--", *paths)
        if r.returncode != 0:
            raise ValueError(r.stderr.strip()[:300])
        r = _git("commit", "-m", msg)
        if r.returncode != 0 and "nothing to commit" not in r.stdout:
            raise ValueError((r.stderr or r.stdout).strip()[:300])
    return paths


def repo_create(name: str, org: str = "") -> dict:
    if not _gh():
        raise ValueError("GitHub CLI(gh)가 없어요. 설치 후 터미널에서 gh auth login → 다시 눌러 주세요. 또는 '이미 있는 저장소 연결'로 바꿔요")
    if not gitops.gh_login():
        raise ValueError("gh 로그인이 필요해요: 터미널에서 gh auth login")
    if _origin():
        raise ValueError("이미 원격 저장소(origin)가 연결돼 있어요")
    name = (name or "").strip()
    if not re.match(r"^[\w.-]{1,100}$", name) or (org and not re.match(r"^[\w.-]{1,100}$", org)):
        raise ValueError("저장소·조직 이름은 영문·숫자·-·_·. 만 써요")
    _ensure_commit()
    full = f"{org}/{name}" if org else name
    r = _run(["gh", "repo", "create", full, "--private", "--source", ".", "--remote", "origin"], timeout=60)
    if r.returncode != 0:
        raise ValueError("저장소 만들기 실패: " + (r.stderr or r.stdout).strip()[:300])
    return {"ok": True, "origin": _origin()}


def repo_connect(url: str) -> dict:
    url = (url or "").strip()
    if not GITHUB_RE.match(url):
        raise ValueError("https://github.com/<계정>/<저장소> 모양의 주소를 넣어 주세요")
    r = _git("remote", "set-url" if _origin() else "add", "origin", url)
    if r.returncode != 0:
        raise ValueError(r.stderr.strip()[:300])
    return {"ok": True, "origin": url}


def first_push() -> dict:
    """GitHub에 main이 아직 없을 때만: 지금 폴더 전부(비밀값·큰 파일 제외)를 main에 기록하고 올린다."""
    if not _origin():
        raise ValueError("먼저 저장소를 만들거나 연결해 주세요")
    r = _git("ls-remote", "--heads", "origin", "main", timeout=20)
    if r.returncode != 0:
        raise ValueError("GitHub에 접속하지 못했어요 (로그인·인터넷): " + r.stderr.strip()[:200])
    if r.stdout.strip():
        raise ValueError("GitHub에 이미 main이 있어요. 첫 업로드 대신 깃허브 탭 '최신 main 받기'로 맞춰 주세요")
    if gitops.status()["branch"] != "main":
        raise ValueError("main 브랜치에서 눌러 주세요 (첫 업로드는 main으로)")
    paths = _commit_all("chore: 기본 폴더·파일 (초기 세팅)")
    p = _git("push", "-u", "origin", "main", timeout=120)
    if p.returncode != 0:
        raise ValueError("업로드 실패: " + p.stderr.strip()[:300])
    return {"ok": True, "committed": len(paths)}


def protect() -> dict:
    orr = _owner_repo()
    if not orr or not _gh():
        raise ValueError("GitHub 저장소 연결과 gh 로그인이 필요해요")
    body = {"required_status_checks": None, "enforce_admins": False,
            "required_pull_request_reviews": {"required_approving_review_count": 0}, "restrictions": None}
    r = _run(["gh", "api", "-X", "PUT", f"repos/{orr[0]}/{orr[1]}/branches/main/protection", "--input", "-"],
             timeout=30, inp=json.dumps(body))
    if r.returncode != 0:
        msg = (r.stderr or r.stdout).strip()[:300]
        if "403" in msg or "Upgrade" in msg or "upgrade" in msg:
            raise ValueError("이 저장소는 요금제상 main 보호 규칙을 켤 수 없어요 (무료 개인 계정 비공개 저장소). 편집툴이 main 직접 기록을 막으니 그대로 진행해도 돼요")
        raise ValueError("main 보호 실패: " + msg)
    return {"ok": True}


def invite(users: list[str]) -> dict:
    orr = _owner_repo()
    if not orr or not _gh():
        raise ValueError("GitHub 저장소 연결과 gh 로그인이 필요해요")
    done, fail = [], []
    for u in users:
        u = (u or "").strip().lstrip("@")
        if not re.match(r"^[A-Za-z0-9-]{1,39}$", u):
            fail.append(f"{u}: 아이디 모양이 아니에요")
            continue
        r = _run(["gh", "api", "-X", "PUT", f"repos/{orr[0]}/{orr[1]}/collaborators/{u}", "-f", "permission=push"], timeout=20)
        (done if r.returncode == 0 else fail).append(u if r.returncode == 0 else f"{u}: {(r.stderr or r.stdout).strip()[:120]}")
    return {"ok": not fail, "invited": done, "failed": fail}


def share_text() -> dict:
    spec = config.load_spec()
    o = re.sub(r"//[^@/]+@", "//", _origin())
    m = GITHUB_RE.match(o)
    web = f"https://github.com/{m.group(2)}/{m.group(3)}" if m else (o or "<저장소 주소>")
    clone = f"{web}.git" if m else web
    P = spec.get("ports") or {}
    txt = f"""[{spec.get('title', '팀')} 시작하기]
1) GitHub 초대 수락 → {web}
2) git clone {clone} → 폴더 열기 (VS Code 추천: Python·Claude Code 확장)
3) python scripts/setup.py → 공유 DB 주소는 GitHub·서버 담당에게 개인 메시지로 받아 붙여 넣기
4) start.bat (macOS: bash start.sh) → http://localhost:{P.get('console', 8100)}/console/ → 내 이름 고르기
5) 머리글 '실시간'이 초록이면 준비 끝. 홈 체크리스트에서 내 담당부터!"""
    return {"text": txt, "repo": web}


# ------------------------------------------------------------------ 기본 폴더·파일 · 유형 바꾸기 (tools/scaffold)
def _scaffold(spec: dict, dry: bool) -> dict:
    tool = os.path.join(config.ROOT, "tools", "scaffold", "scaffold.py")
    if not os.path.exists(tool):
        raise ValueError("tools/scaffold/scaffold.py가 없어요. 스킬로 만든 저장소에서만 다시 만들기가 돼요")
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as f:
        json.dump(spec, f, ensure_ascii=False)
        tmp = f.name
    try:
        args = [sys.executable, tool, tmp, config.ROOT, "--in-place", "--json"] + (["--dry-run"] if dry else [])
        r = _run(args, timeout=120)
    finally:
        os.remove(tmp)
    if r.returncode != 0:
        raise ValueError((r.stderr or r.stdout).strip()[-400:])
    return json.loads(r.stdout.strip().splitlines()[-1])


def files_make() -> dict:
    spec = config.load_spec()
    r = _scaffold(spec, dry=False)
    _after_regen()
    return r


def _after_regen() -> None:
    config._spec_cache["mtime"] = None
    try:
        from . import checks, files, live
        files.sync_screens(config.load_spec())
        checks.invalidate()
        live.kick()
    except Exception:
        pass


def choose(item_id: str, option: str, member: str | None, confirm: bool = False) -> dict:
    """드롭다운 선택. 구조가 바뀌는 선택(유형)은 미리보기 → confirm=True일 때 다시 만들기."""
    spec = config.load_spec()
    items = spec.get("checklist", [])
    it = next((c for c in items if c.get("id") == item_id), None)
    if not it or not it.get("choice"):
        raise ValueError("선택지가 있는 항목이 아니에요")
    if not any(o["id"] == option for o in it["choice"]["options"]):
        raise ValueError("없는 선택지예요")
    if it["choice"].get("affects") == "type":
        if option == "data-dashboard" or spec.get("console") == "team1":
            raise ValueError("데이터 대시보드형(1팀편집툴)과 다른 유형 사이는 바꿀 수 없어요. 스킬에 기획안을 주고 새로 만들어 주세요")
        new = json.loads(json.dumps(spec))
        old_type = new.get("type")
        new["type"] = option
        if option != old_type:
            new.pop("roles", None)
            new["stack"] = {k: v for k, v in (new.get("stack") or {}).items() if k in ("backend", "db")}
        prev = json.loads(json.dumps(items))
        for c in prev:
            if c.get("id") == item_id:
                c["choice"]["selected"] = option
        new["_prev_checklist"] = prev
        new.pop("checklist", None)
        preview = _scaffold(new, dry=True)
        if not confirm:
            return {"preview": preview, "from": old_type, "to": option}
        r = _scaffold(new, dry=False)
        _after_regen()
        store.log(member, "plan", f"프로젝트 유형 {old_type} → {option}: 새 파일 {len(r['made'])} · 바뀐 뼈대 {len(r['updated'])}")
        return {"applied": r, "from": old_type, "to": option}
    it["choice"]["selected"] = option
    config.save_spec(spec)
    store.log(member, "plan", f"'{it['title']}' 선택: {next(o['label'] for o in it['choice']['options'] if o['id'] == option)}")
    try:
        from . import checks
        checks.invalidate()
    except Exception:
        pass
    return {"ok": True}
