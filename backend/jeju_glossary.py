"""
제주어 낱말 풀이 찾기 — 말로 기록(F-04) 초안 AI가 제주어 문장을 알아듣게 돕는다.

흐름: 받아쓴 문장 → 낱말마다 jeju_words(공유 DB, 개정증보 제주어사전 2009)에서 찾기
      → 찾은 풀이만 프롬프트 {jeju_words} 칸에 넣는다. 뜻을 정하는 건 AI, 사전은 참고 자료.

- 사전은 서버가 켜질 때 뒤에서 한 번 읽어 메모리에 둔다 (약 2만 4천 개, 0.4MB).
  런던 DB에 낱말마다 물으면 한 번에 2~3초라, 메모리에서 찾는다.
- 아직 다 못 읽었거나 DB가 없으면 풀이 없이 진행한다 (N-02: AI 기능은 사전 없이도 돈다).
- 표 주인: jeju_words는 data/jeju-dict 담당 표 → 여기서는 읽기만 한다.
- 입력 문장은 메모리에서만 쓰고 저장·로그에 남기지 않는다.
"""
import re
import threading
import unicodedata

SOURCE = "개정증보 제주어사전(2009)"
MAX_WORDS = 12        # 프롬프트에 넣는 풀이 수 (토큰 아끼기: Groq 분당 8천 토큰)
MAX_MEANING = 40      # 풀이 한 줄 길이

# 서비스 용어·숫자 말은 표준어 뜻으로 쓰이므로 사전에서 찾지 않는다 (예: 마리 → '마루'로 잘못 풀이)
SKIP = {
    "광어", "넙치", "수조", "폐사", "마리", "사료", "산소", "액화산소", "수온", "출하", "경보", "주의보",
    "예비특보", "특보", "양식장", "크기", "증상", "오늘", "어제", "그제", "그저께", "내일", "아침", "저녁", "점심",
}
# 낱말 끝에 붙는 조사: 이것만 떼고 찾는다 (아무 데서나 자르면 '이수다' → '이수(말 나이)'처럼 틀림)
PARTICLES = sorted(["이", "가", "을", "를", "은", "는", "에", "에서", "에게", "도", "로", "으로", "와", "과",
                    "의", "랑", "이랑", "만", "신디", "더레", "디", "광",
                    "들", "들이", "들은", "들을", "들도", "들신디"], key=len, reverse=True)

_index: dict[str, list[tuple[str, str]]] = {}   # 찾기 열쇠 → [(표제어, 뜻)]
_state = {"ready": False, "loading": False, "error": ""}
_lock = threading.Lock()

# 받아쓰기(STT)는 ㅚ·ㅙ·ㅞ, ㅐ·ㅔ를 섞어 적는다 (괴기 ↔ 궤기) → 같은 열쇠로 맞춘다
_VOWEL = str.maketrans({"ᅬ": "ᅰ", "ᅫ": "ᅰ", "ᅢ": "ᅦ", "ᅤ": "ᅨ"})


def _key(word: str) -> str:
    return unicodedata.normalize("NFC", unicodedata.normalize("NFD", word).translate(_VOWEL))


def _head(meaning: str) -> str:
    """뜻의 첫 낱말: '① 물(水). ② …' → '물'."""
    m = re.sub(r"^[①-⑩\s]+", "", meaning)
    return re.split(r"[(.,;\s]", m, 1)[0]


def _load() -> None:
    from . import db
    try:
        rows = db.fetch_all(
            "select lemma, search_forms, meaning from jeju_words where not is_affix and meaning is not null")
    except Exception as e:  # 표가 없거나 DB가 없음 → 풀이 없이 진행
        _state.update(loading=False, error=type(e).__name__)
        return
    index: dict[str, list[tuple[str, str]]] = {}
    for r in rows:
        meaning = re.sub(r"\s+", " ", r["meaning"]).strip()
        if _head(meaning) == r["lemma"]:
            continue  # 표준어와 같은 말 (서른 → 서른) — 풀이가 필요 없다
        for f in r["search_forms"]:
            if len(f) >= 2:
                lst = index.setdefault(_key(f), [])
                if (r["lemma"], meaning) not in lst:
                    lst.append((r["lemma"], meaning))
    _index.clear()
    _index.update(index)
    _state.update(ready=True, loading=False, error="")


def preload() -> None:
    """뒤에서 사전 읽기 시작 (서버가 켜질 때 한 번). 기다리지 않는다."""
    with _lock:
        if _state["ready"] or _state["loading"]:
            return
        _state["loading"] = True
    threading.Thread(target=_load, daemon=True, name="jeju-glossary").start()


def _candidates(token: str) -> list[str]:
    out = [token]
    for p in PARTICLES:
        if token.endswith(p) and len(token) - len(p) >= 2:
            out.append(token[: -len(p)])
    return out


def lookup(text: str) -> list[dict]:
    """문장에 나온 제주어 낱말과 뜻. 사전이 아직 없으면 []."""
    if not _state["ready"]:
        preload()
        return []
    found, seen = [], set()
    for token in re.findall(r"[가-힣]{2,}", text or ""):
        for c in _candidates(token):
            if c in SKIP:
                break
            hits = _index.get(_key(c))
            if hits:
                if c not in seen:
                    seen.add(c)
                    meaning = " / ".join(m for _, m in hits[:2])  # 같은 소리 다른 뜻은 2개까지
                    found.append({"word": c, "meaning": meaning[:MAX_MEANING]})
                break
        if len(found) >= MAX_WORDS:
            break
    return found


def prompt_text(text: str) -> str:
    """프롬프트 {jeju_words} 칸에 넣을 글."""
    words = lookup(text)
    if not words:
        return "(문장에서 찾은 제주어 낱말 없음)"
    return "\n".join(f"- {w['word']}: {w['meaning']}" for w in words) + f"\n(출처: {SOURCE})"


def status() -> dict:
    return {"ready": _state["ready"], "words": len(_index), "error": _state["error"]}
