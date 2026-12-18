"""
제주어사전 JSONL 정제 → jeju_words 표 적재. 담당: backend/AI
먼저: python scripts/parse_jeju_dict.py "<PDF>"  (data/raw/jeju_words.jsonl 생성)
      python -m backend.db_init                 (db/schema/jeju_words.sql 로 표 만들기)

    python scripts/load_jeju_words.py            # 정제 + 적재 (표를 비우고 통째로 다시 넣음)
    python scripts/load_jeju_words.py --dry-run  # 정제만: data/raw/jeju_words.clean.jsonl + 통계

정제
  - search_forms: 말소리를 받아쓴 글(STT)에는 아래아가 없으므로 현대 한글 형태를 함께 둔다.
      ㆍ → ㅗ/ㅏ/ㅓ, ᆢ → ㅛ/ㅕ (ᄒᆞ다 → 호다·하다·허다). 현대 한글로 다 못 바꾸는 옛 자모는 원형만.
  - meaning: 뜻풀이가 없고 '→ 다른 말'만 있는 항목은 그 말의 뜻을 빌려 온다(최대 3번 따라감).
      빌려 온 항목 번호는 meaning_from 에 남긴다.
  - 뜻에서 형태소 하이픈 제거 (누비-옷 → 누비옷). 원문(raw)·표제어는 그대로.
  - is_affix: 어미·접사 — 낱말 찾기에서 뺄 수 있게 표시.
"""
import argparse
import json
import os
import re
import sys
import unicodedata
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

ARAEA, SSANG_ARAEA = "\u119e", "\u11a2"
# (ㆍ 대신, ᆢ 대신) — 제주 말소리에서 ㆍ는 ㅗ와 ㅏ·ㅓ 사이, ᆢ는 ㅛ·ㅕ에 가깝다
MODERN_VOWELS = [("\u1169", "\u116d"), ("\u1161", "\u1167"), ("\u1165", "\u1167")]
OLD_JAMO = re.compile(r"[\u1100-\u11ff\ua960-\ua97f\ud7b0-\ud7ff]")
AFFIX_POS = {"어미", "선어말어미", "접두사", "접사·첨사"}
HANGUL = r"[가-힣\u1100-\u11ff\ua960-\ua97f\ud7b0-\ud7ff]"


def modern_forms(word):
    """아래아가 든 말을 현대 한글 형태로. 옛 자모가 남으면 그 형태는 버린다."""
    if ARAEA not in word and SSANG_ARAEA not in word:
        return []
    out = []
    for a, ssang in MODERN_VOWELS:
        t = unicodedata.normalize("NFD", word).replace(ARAEA, a).replace(SSANG_ARAEA, ssang)
        t = unicodedata.normalize("NFC", t)
        if not OLD_JAMO.search(t) and t not in out:
            out.append(t)
    return out


def search_forms(row):
    base = [row["lemma"], row["lemma"].replace(" ", "")]
    forms = []
    for b in base:
        for f in [b] + modern_forms(b):
            if f and f not in forms:
                forms.append(f)
    return forms


def plain(text):
    """형태소 하이픈 제거: 누비-옷 → 누비옷, 가늠-하다 → 가늠하다."""
    if not text:
        return text
    return re.sub(rf"(?<={HANGUL})-(?={HANGUL})", "", text)


def ref_key(word):
    """참조 대상 표기 정리: 가달-질② → 가달-질"""
    return re.sub(r"[①-⑩]+$", "", word).strip()


def clean(rows):
    by_head, by_lemma = {}, {}
    for r in rows:
        by_head.setdefault(r["headword"], []).append(r)
        by_head.setdefault(re.sub(r"[(\[][^)\]]*[)\]]", "", r["headword"]), []).append(r)
        by_lemma.setdefault(r["lemma"], []).append(r)

    def resolve(word):
        k = ref_key(word)
        return by_head.get(k) or by_lemma.get(re.sub(r"[-0-9]", "", re.sub(r"[(\[][^)\]]*[)\]]", "", k))) or []

    stats = Counter()
    for r in rows:
        r["is_affix"] = bool(AFFIX_POS & set(r["pos"])) or r["headword"].startswith("-")
        r["search_forms"] = search_forms(r)
        targets = [t for w in r["see_also"] for t in resolve(w)]
        r["see_also_ids"] = sorted({t["id"] for t in targets})
        stats["참조 연결됨" if targets else ("참조 못 찾음" if r["see_also"] else "참조 없음")] += 1

    by_id = {r["id"]: r for r in rows}
    for r in rows:
        r["meaning"], r["meaning_from"] = plain(r["definition"]), None
        if r["meaning"]:
            continue
        # 뜻이 없으면 → 참조, 그다음 = 같은 말 순서로 빌려 온다 (최대 3번)
        cur, hops = r, 0
        while hops < 3 and not cur["definition"]:
            nxt = [by_id[i] for i in cur["see_also_ids"]] or [t for w in cur["synonyms"] for t in resolve(w)]
            if not nxt:
                break
            cur, hops = nxt[0], hops + 1
        if cur is not r and cur["definition"]:
            r["meaning"], r["meaning_from"] = plain(cur["definition"]), cur["id"]
            stats["뜻 빌려 옴"] += 1
        else:
            stats["뜻 없음"] += 1
    return stats


COLUMNS = ["word_id", "headword", "lemma", "search_forms", "homonym", "hanja", "pos", "domain", "is_affix",
           "definition", "meaning", "meaning_from", "examples", "regions", "synonyms", "see_also",
           "see_also_ids", "old_form", "short_form", "source", "page", "raw", "flags"]


def load(rows):
    from dotenv import load_dotenv
    from psycopg.types.json import Jsonb

    load_dotenv(os.path.join(ROOT, ".env"))
    from backend.db import connect

    with connect() as c:                      # 한 트랜잭션: 실패하면 이전 데이터가 그대로 남음
        c.execute("TRUNCATE jeju_words")
        with c.cursor().copy(f"COPY jeju_words ({', '.join(COLUMNS)}) FROM STDIN") as cp:
            for r in rows:
                cp.write_row([r["id"], r["headword"], r["lemma"], r["search_forms"], r["homonym"], r["hanja"],
                              r["pos"], r["domain"], r["is_affix"], r["definition"], r["meaning"],
                              r["meaning_from"], Jsonb(r["examples"]), r["regions"], r["synonyms"],
                              r["see_also"], r["see_also_ids"], r["old_form"], r["short_form"], r["source"],
                              r["page"], r["raw"], r["flags"]])
        return c.execute("SELECT count(*) AS n FROM jeju_words").fetchone()["n"]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--src", default=os.path.join(ROOT, "data", "raw", "jeju_words.jsonl"))
    ap.add_argument("--clean-out", default=os.path.join(ROOT, "data", "raw", "jeju_words.clean.jsonl"))
    ap.add_argument("--dry-run", action="store_true", help="정제만 하고 DB에는 넣지 않기")
    args = ap.parse_args()

    if not os.path.exists(args.src):
        sys.exit(f"{args.src} 가 없어요. 먼저 scripts/parse_jeju_dict.py 를 돌려 주세요")
    with open(args.src, encoding="utf-8") as f:
        rows = [json.loads(line) for line in f]

    stats = clean(rows)
    with open(args.clean_out, "w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")

    print(f"정제 {len(rows)}개 → {args.clean_out}")
    print("  어미·접사:", sum(r["is_affix"] for r in rows),
          "· 현대 한글 검색형 추가된 항목:", sum(len(r["search_forms"]) > 1 for r in rows))
    print("  ", dict(stats))
    if args.dry_run:
        return
    n = load(rows)
    print(f"적재 완료: jeju_words {n}행")


if __name__ == "__main__":
    main()
