"""
편집툴 버튼 → VS Code의 Claude Code 채팅을 열고 명령을 입력칸에 채운다 (보내기는 사람이).

  - 바로 실행하지 않는다: 사람이 명령을 확인·수정하고, 추가 질문도 같은 채팅에서 이어 간다
  - 같은 채팅 이어 쓰기: 처음 연 채팅의 대화 ID를 찾아 .console/claude-session.json에 기억한다 (노트북마다 따로)
  - localhost 화면에서만 (main.py local_only)
"""
from __future__ import annotations

import json
import os
import time

from . import config, store

# ================================================================== VS Code의 Claude Code 채팅에 '붙여 넣기만' 하기
# 문서(code.claude.com VS Code 설정 'Open a Claude Code tab from other tools'):
#   vscode://anthropic.claude-code/open?prompt=...&session=...
#   prompt는 입력칸에 채워지기만 하고 보내지 않는다 · session은 VS Code에 열린 폴더의 대화 ID (없으면 새 대화)
# 같은 채팅을 다시 쓰려면 대화 ID가 필요한데, 대화는 사람이 VS Code에서 처음 보낼 때 생긴다.
# → 새 채팅을 연 시각을 적어 두고, 그 뒤 이 폴더에서 생긴 대화 기록(~/.claude/projects/*/<ID>.jsonl)을 찾아 묶는다.
import urllib.parse as _up

URL_LIMIT = 1800          # 이보다 긴 주소는 명령을 파일로 넘긴다 (OS·브라우저마다 주소 길이 한계가 달라서, 확인 필요)


def _claude_home() -> str:
    return os.environ.get("CLAUDE_CONFIG_DIR") or os.path.join(os.path.expanduser("~"), ".claude")


def _norm(p: str) -> str:
    return os.path.normcase(os.path.realpath(p)).rstrip("\\/")


def _session_state_path() -> str:
    return os.path.join(config.ROOT, ".console", "claude-session.json")


def _load_sess() -> dict:
    try:
        with open(_session_state_path(), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def _save_sess(st: dict) -> None:
    os.makedirs(os.path.dirname(_session_state_path()), exist_ok=True)
    with open(_session_state_path(), "w", encoding="utf-8") as f:
        json.dump(st, f, ensure_ascii=False)


def _session_info(path: str) -> dict | None:
    """대화 기록 파일 앞부분에서 작업 폴더(cwd)와 첫 메시지를 읽는다."""
    cwd, first = None, ""
    try:
        with open(path, encoding="utf-8", errors="replace") as f:
            for i, line in enumerate(f):
                if i > 60:
                    break
                try:
                    m = json.loads(line)
                except ValueError:
                    continue
                cwd = cwd or m.get("cwd")
                if not first and m.get("type") == "user":
                    c = (m.get("message") or {}).get("content")
                    if isinstance(c, list):
                        c = " ".join(x.get("text", "") for x in c if isinstance(x, dict))
                    first = (c or "").strip().replace("\n", " ")[:80]
                if cwd and first:
                    break
    except OSError:
        return None
    if not cwd or _norm(cwd) != _norm(config.ROOT):
        return None
    return {"id": os.path.splitext(os.path.basename(path))[0], "mtime": os.path.getmtime(path), "first": first}


def sessions(since: float = 0, limit: int = 8) -> list[dict]:
    """이 폴더에서 연 Claude Code 대화들 (최근 것부터)."""
    root = os.path.join(_claude_home(), "projects")
    out = []
    if not os.path.isdir(root):
        return out
    for d in os.listdir(root):
        dp = os.path.join(root, d)
        if not os.path.isdir(dp):
            continue
        for fn in os.listdir(dp):
            if not fn.endswith(".jsonl"):
                continue
            p = os.path.join(dp, fn)
            try:
                if os.path.getmtime(p) < since:
                    continue
            except OSError:
                continue
            info = _session_info(p)
            if info:
                out.append(info)
    return sorted(out, key=lambda x: -x["mtime"])[:limit]


def session_state() -> dict:
    """묶인 대화 ID. 아직 없으면 '새 채팅을 연 뒤 생긴 대화'를 찾아 묶는다."""
    st = _load_sess()
    if st.get("session"):
        if not any(s["id"] == st["session"] for s in sessions(limit=50)):
            st.pop("session")                     # 지워졌거나 다른 폴더 → 다시 새 채팅
            _save_sess(st)
    if not st.get("session") and st.get("pending_since"):
        found = sessions(since=st["pending_since"] - 5, limit=1)
        if found:
            st["session"] = found[0]["id"]
            st["bound_at"] = time.time()
            st.pop("pending_since", None)
            _save_sess(st)
    cur = next((s for s in sessions(limit=50) if s["id"] == st.get("session")), None)
    return {"session": st.get("session"), "pending": bool(st.get("pending_since")), "current": cur}


def bind(session_id: str | None) -> dict:
    st = _load_sess()
    if session_id:
        if not any(s["id"] == session_id for s in sessions(limit=50)):
            raise ValueError("이 폴더에서 연 Claude Code 대화가 아니에요")
        st.update(session=session_id, bound_at=time.time())
        st.pop("pending_since", None)
    else:
        st.pop("session", None)
        st.pop("pending_since", None)
    _save_sess(st)
    return session_state()


def open_link(prompt: str, title: str, new: bool = False) -> dict:
    """VS Code Claude Code 탭을 여는 주소를 만든다. 보내기(Enter)는 사람이 한다."""
    if not prompt.strip():
        raise ValueError("명령이 비어 있어요")
    if new:
        bind(None)
    cur = session_state()
    sid = cur["session"]
    text, prompt_file = prompt, None
    enc = _up.quote(text, safe="")
    if len(enc) > URL_LIMIT:
        # 긴 명령은 파일로: 내 노트북에만 남고(.console은 git·공유 제외) VS Code에서 열어 고칠 수 있다
        stamp = time.strftime("%m%d-%H%M%S")
        safe = "".join(ch for ch in (title or "명령") if ch.isalnum() or ch in " -_")[:30].strip().replace(" ", "-") or "명령"
        prompt_file = f".console/prompts/{stamp}-{safe}.md"
        ab = os.path.join(config.ROOT, prompt_file)
        os.makedirs(os.path.dirname(ab), exist_ok=True)
        with open(ab, "w", encoding="utf-8") as f:
            f.write(f"# {title}\n\n{prompt}\n")
        text = (f"[{title}] 명령이 길어서 파일로 넣었어요. `{prompt_file}` 파일을 읽고 그 지시대로 진행해 줘.\n"
                f"(보내기 전에 이 파일이나 이 입력칸에서 명령을 고쳐도 돼요)")
        enc = _up.quote(text, safe="")
    url = "vscode://anthropic.claude-code/open?prompt=" + enc + (f"&session={_up.quote(sid, safe='')}" if sid else "")
    if not sid:
        st = _load_sess()
        st["pending_since"] = time.time()          # 사람이 VS Code에서 처음 보내면 생기는 대화를 다음 번에 묶는다
        _save_sess(st)
    root = config.ROOT.replace("\\", "/")
    folder_url = "vscode://file/" + _up.quote(root, safe="/:")      # Windows: vscode://file/C:/... · macOS·Linux: vscode://file//Users/...
    store.log(None, "ai", f"Claude Code에 명령 넣기: {title} ({'이어서' if sid else '새 채팅'})")
    return {"url": url, "folder_url": folder_url, "session": sid, "new": not sid, "prompt_file": prompt_file,
            "current": cur.get("current")}


def vscode_extension() -> dict:
    """VS Code에 Claude Code 확장이 깔려 있는지 대략 본다 (확장 폴더 이름으로)."""
    home = os.path.expanduser("~")
    for base in (".vscode/extensions", ".cursor/extensions", ".vscode-insiders/extensions"):
        p = os.path.join(home, base)
        try:
            hit = sorted(d for d in os.listdir(p) if d.lower().startswith("anthropic.claude-code"))
        except OSError:
            continue
        if hit:
            return {"ok": True, "where": base.split("/")[0], "version": hit[-1].split("-")[-1] if "-" in hit[-1] else ""}
    return {"ok": None}
