"""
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
                                 # User-Agent: 파이썬 기본값(Python-urllib)은 Groq 등 일부 AI 서버가 막는다 (403 error code 1010)
                                 headers={"Content-Type": "application/json", "User-Agent": "gwangeohae-backend", **headers})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"AI 서버 오류 {e.code}: {e.read().decode('utf-8', 'replace')[:300]}")


def chat(message: str, history: list | None = None, prompt: str = "system.md", **values) -> tuple[str, bool]:
    """(답, mock 여부). prompt: ai/prompts/ 안의 프롬프트 파일 (양식 초안은 form_draft.md)."""
    key = os.environ.get("AI_API_KEY", "")
    system = load_prompt(prompt, **values)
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
