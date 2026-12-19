"""
제주어사전 PDF → JSONL (DB 적재 전 단계). 담당: backend/AI
말로 기록(F-04)에서 제주어 문장을 이해하도록 프롬프트에 넣을 '용어 풀이' 원천 데이터.

    python scripts/parse_jeju_dict.py "<개정증보 제주어사전(2009).pdf>"
      → data/raw/jeju_words.jsonl      전체 (Git에 올리지 않음 · data/raw/는 .gitignore)
      → data/jeju_words.sample.jsonl   검토용 샘플
      → 화면에 통계·의심 항목 개수

처리 순서
  1. pypdf로 쪽별 글자 추출 (본문 15~900쪽, 901쪽부터 표기법 부록은 그림이라 글자 없음)
  2. 한컴 글꼴의 옛한글(아래아 등)은 '한양 PUA' 코드로 나옴 → hypua2jamo로 유니코드 옛한글로 바꿈
     글꼴에 없는 옛한글 45종(ᄁᆞᆷ, ᄋᆢᇁ …)은 글자 대신 작은 그림으로 들어 있음 → data/jeju_glyphs.json
     (그림을 보고 읽은 표)로 그 자리에 글자를 끼워 넣음. 표에 없는 그림은 □ (확인 필요)
  3. 쪽마다 첫 줄(머리말: 그 쪽 첫·끝 표제어)을 버림
  4. 표제어 줄(표제어 + 품사 기호/어미/구/두/선어말)을 기준으로 항목을 나눔
  5. 줄 이어 붙이기: 줄 끝에 공백이 있으면 띄어 쓰고, 없으면 붙임 (한국어 줄바꿈은 음절 사이에서 일어남)
  6. 항목을 칸으로 나눔. 원문(raw)은 항상 같이 남겨서 파싱이 틀려도 LLM·사람이 원문을 볼 수 있게 함

품사 기호 → 이름은 사전 일러두기가 그림이라 글자로 확인되지 않아 데이터 용례로 추정했다 (확인 필요).
분야 표시(<지> <식> <동> …)는 뜻을 추정하지 않고 기호 그대로 남긴다.
"""
import argparse
import hashlib
import json
import os
import random
import re
import sys
from collections import Counter

try:
    import pypdf
    from hypua2jamo import translate as hypua_to_unicode
except ImportError:
    sys.exit("pypdf, hypua2jamo 가 필요해요: pip install -r requirements.txt")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOURCE = "개정증보 제주어사전(2009), 제주특별자치도"

# 품사 기호(PDF 글꼴의 사용자 영역 글자). 이름은 용례로 추정 — 확인 필요
POS_SYMBOLS = {
    "\U000F00C3": "명사",     # 가보, 올레, 가마귀
    "\U000F00BF": "동사",     # 가끄다(깎다), 가다
    "\U000F00F0": "형용사",   # 가깝다, 가련-ᄒᆞ다
    "\U000F00CC": "부사",     # 가당(가다가), 가물-가물
    "\U000F00E6": "조사",     # 가, 과, 고라(더러)
    "\U000F00B3": "감탄사",   # 거-봐라, 게(그럼), 계메(글쎄)
    "\U000F00BD": "대명사",   # 너, 그듸(거기)
    "\U000F00D3": "수사",     # 넷, 다섯
    "\U000F00B4": "관형사",   # 네3, 멧2(몇), 닷2
    "\U000F00C6": "접사·첨사",  # -꾼, -덜, 계2(강세 첨사)
}
SHORT_FORM_MARK = "\U000F0133"   # 오름 항목의 줄임 이름 앞 기호 (예: 󰄳 갑선이)
TEXT_POS = {"어미": "어미", "선어말": "선어말어미", "두": "접두사", "구": "관용구"}

SYM = "[" + "".join(POS_SYMBOLS) + "]"
HW_CHARS = r"[^\s＊*\[\]=→.,?!()<>" + "".join(POS_SYMBOLS) + "]"   # 품사 기호는 표제어에 안 들어감
HEADWORD = rf"{HW_CHARS}+(?:[(\[][^)\]]*[)\]]\d*)?"   # 가사-봉1(加沙峰), 공장(工場)2, 한-내[大川]
ENTRY_START = [
    # 여러 어절 표제어도 있음: 갈치 나끄는 소리 󰃃, 게미또롱-ᄒᆞ다. 󰃰
    re.compile(rf"^(?P<hw>(?:{HW_CHARS}+ ){{0,4}}{HEADWORD})\.?\s*(?P<pos>(?:{SYM}\s*)+)(?P<body>.*)$"),
    re.compile(rf"^(?P<hw>-{HEADWORD})\s+(?P<pos>어미|선어말)\s+(?P<body>.*)$"),
    re.compile(rf"^(?P<hw>{HEADWORD}-)\s+(?P<pos>두)\s\s(?P<body>.*)$"),
    re.compile(rf"^(?P<hw>(?:{HW_CHARS}+ ){{1,4}}{HW_CHARS}+)\s(?P<pos>구)\s\s(?P<body>.*)$"),
]
PUA_LEFT = re.compile(r"[\uE000-\uF8FF\U000F0000-\U000FFFFF]")
CAPTION = re.compile(r"^[^\s\d.,＊\[\]=→()<>]+\d*$")   # 삽화 이름표 (예: 감은돔) — 공백 없이 한 낱말만 있는 줄
REGION = re.compile(r"\[([^\[\]]+)\]")
MISSING = "□"
# 장(ㄱ, ㄴ …)마다 표제어 첫소리로 올 수 있는 것. 벗어나면 첫 글자가 빠졌을 수 있음
SECTION_ONSETS = {"ㄱ": "ㄱㄲ", "ㄷ": "ㄷㄸ", "ㅂ": "ㅂㅃ", "ㅅ": "ㅅㅆ", "ㅈ": "ㅈㅉ"}
ONSETS = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ"


def onset(word):
    """첫 글자의 첫소리. 옛한글 자모(U+1100~)와 완성형 모두."""
    w = word.lstrip("-")
    if not w:
        return None
    o = ord(w[0])
    if 0xAC00 <= o <= 0xD7A3:
        return ONSETS[(o - 0xAC00) // 588]
    if 0x1100 <= o <= 0x1112:
        return ONSETS[o - 0x1100]
    return None


def load_glyphs(path):
    """글자 대신 작은 그림으로 들어간 옛한글 → 글자 (data/jeju_glyphs.json, 사람이 그림을 보고 읽은 값)."""
    if not path or not os.path.exists(path):
        return {}
    with open(path, encoding="utf-8") as f:
        return {h: g["text"] for h, g in json.load(f)["glyphs"].items()}


def page_text(page, glyphs, stats):
    """쪽 글자 추출. 글자 그림(높이 40px 이하 이미지)을 만나면 그 자리에 글자를 끼워 넣는다.
    줄 위치는 y 좌표로 판단: 그림이 앞 글자보다 반 줄 넘게 아래면 새 줄의 시작.
    pypdf가 그림 다음 글자 앞에 넣는 '\\n '은 그 글자가 그림과 같은 줄이면 지운다."""
    parts = []
    res = page.get("/Resources") or {}
    xobjects = res.get("/XObject") or {}
    state = {"y": None, "after_glyph": None}       # 마지막 글자/그림의 y, 바로 앞이 그림이면 그 y
    same_line = lambda a, b: a is not None and b is not None and abs(a - b) < 6

    def on_text(text, cm, tm, *_):
        if not text:
            return
        if state["after_glyph"] is not None:
            if not text.strip():                     # 줄바꿈만 온 조각은 다음 글자를 보고 판단
                state["pending"] = state.get("pending", "") + text
                return
            y = tm[4] * cm[1] + tm[5] * cm[3] + cm[5]
            text = state.pop("pending", "") + text
            if same_line(y, state["after_glyph"]):
                text = re.sub(r"^\n ?", "", text)
            state["after_glyph"] = None
        if text.strip():
            state["y"] = tm[4] * cm[1] + tm[5] * cm[3] + cm[5]
        parts.append(text)

    def on_op(op, args, cm, tm):
        if op != b"Do" or not args or args[0] not in xobjects:
            return
        obj = xobjects[args[0]].get_object()
        if obj.get("/Subtype") != "/Image" or obj.get("/Height", 999) > 40:
            return
        key = hashlib.sha1(obj.get_data()).hexdigest()[:12]
        text = glyphs.get(key)
        stats["glyph_known" if text else "glyph_unknown"] += 1
        y = cm[5] + 1.3                                  # 그림 아래 끝 → 글자 기준선 높이로
        new_line = state["y"] is not None and not same_line(y, state["y"])
        if new_line and parts and not parts[-1].endswith("\n"):
            parts.append("\n")
        parts.append(text or MISSING)
        state["y"] = state["after_glyph"] = y

    page.extract_text(visitor_text=on_text, visitor_operand_before=on_op)
    return "".join(parts)


def extract_lines(pdf_path, first_page, last_page, glyphs, stats):
    """(쪽 번호, 줄) 목록. 머리말(첫 줄)은 버린다."""
    reader = pypdf.PdfReader(pdf_path)
    out = []
    for i in range(first_page - 1, min(last_page, len(reader.pages))):
        text = hypua_to_unicode(page_text(reader.pages[i], glyphs, stats), composed=True)
        lines = text.split("\n")
        body = lines if re.fullmatch(r"\s*[ㄱ-ㅎ]\s*", lines[0]) else lines[1:]   # 장 첫 쪽은 머리말 대신 'ㄴ'
        out += [(i + 1, line) for line in mark_missing_glyphs(body)]
    return out


def mark_missing_glyphs(lines):
    """옛한글 일부 글자는 PDF에 글자 정보가 없어 사라진다. 그 자리는 줄이 공백으로 시작하는 흔적만 남음.
    예) 'ᄀᆞ' + ' 시리 󰃌' (원래 ᄀᆞᆸ시리) → 'ᄀᆞ□시리 󰃌'. 복원은 못 하고 □로 표시한다 (확인 필요)."""
    out = []
    for line in lines:
        if line.startswith(" ") and line.strip():
            line = MISSING + line.lstrip()
            if out and len(out[-1].strip()) <= 3 and " " not in out[-1].strip():
                line = out.pop().strip() + line          # 'ᄀᆞ' 한 글자 줄 + 다음 줄 = 한 표제어
        out.append(line)
    return out


def match_entry(line):
    for pat in ENTRY_START:
        m = pat.match(line)
        if m:
            return m
    return None


def join_lines(lines):
    """줄 끝 공백이 있으면 띄어 쓰고, 없으면 붙인다."""
    text = ""
    for ln in lines:
        text += ln if (not text or text.endswith(" ")) else ln.lstrip()
    return re.sub(r"\s+", " ", text).strip()


def split_entries(lines):
    entries, cur, section = [], None, "ㄱ"
    lines = list(lines)
    i = -1
    while i + 1 < len(lines):
        i += 1
        page, line = lines[i]
        if re.fullmatch(r"\s*[ㄱ-ㅎ]\s*", line):      # 'ㄱ' 같은 장 제목
            section = line.strip()
            continue
        m = match_entry(line)
        # 표제어의 한자 괄호가 두 줄에 걸친 경우: 자배-봉(資盃峰ㆍ子盃峰ㆍ資⏎輩峰ㆍ雌輩峰) 󰃃
        if not m and line.count("(") > line.count(")") and i + 1 < len(lines):
            m2 = match_entry(line.rstrip() + lines[i + 1][1].lstrip())
            if m2 and ")" in m2.group("hw"):
                m, i = m2, i + 1
        if m:
            cur = {"page": page, "hw": m.group("hw").strip(), "pos": m.group("pos"),
                   "lines": [m.group("body")], "section": section}
            entries.append(cur)
        elif cur:
            prev = cur["lines"][-1].rstrip()
            if CAPTION.match(line) and (prev.endswith(".") or prev.endswith("]")):
                cur.setdefault("captions", []).append(line.strip())
                continue
            cur["lines"].append(line)
    return entries


def take_examples(body):
    """＊제주어 문장.(표준어 번역) 을 뽑고 나머지 본문을 돌려준다."""
    examples, rest, i = [], [], 0
    while True:
        j = body.find("＊", i)
        if j < 0:
            rest.append(body[i:])
            break
        rest.append(body[i:j])
        k, depth, start = j + 1, 0, None
        while k < len(body):
            ch = body[k]
            if ch == "(":
                prev = body[j + 1:k].rstrip()
                if depth == 0 and prev and prev[-1] in ".?!…’”" and start is None:
                    start = k
                depth += 1
            elif ch == ")":
                depth -= 1
                if depth == 0 and start is not None:
                    k += 1
                    break
            elif depth == 0 and start is None and ch in "＊[":
                break
            k += 1
        seg = body[j + 1:k].strip()
        if start is not None:
            jeju, std = body[j + 1:start].strip(), body[start + 1:k - 1].strip()
        else:
            jeju, std = seg, None
        proverb = jeju.startswith("(속)")
        if proverb:
            jeju = jeju[len("(속)"):].strip()
        examples.append({"jeju": jeju, "standard": std, "proverb": proverb})
        i = k
        if i < len(body) and body[i] == ".":
            i += 1
    return examples, " ".join(rest)


def split_list(s):
    return [w.strip() for w in re.split(r",\s*", s) if w.strip()]


def lemma_of(word):
    """검색용: 하이픈·동음이의 번호·한자 괄호 제거. 가사-봉1(加沙峰) → 가사봉"""
    w = re.sub(r"[(\[][^)\]]*[)\]]", "", word)
    w = re.sub(r"[0-9①-⑩]+$", "", w)
    return w.replace("-", "").strip()


def load_fixes(path):
    """사람이 PDF 그림을 보고 고친 값. (쪽, 추출된 표제어) → {headword, raw}"""
    if not path or not os.path.exists(path):
        return {}
    with open(path, encoding="utf-8") as f:
        items = json.load(f)["fixes"]
    return {(x["page"], x["extracted"]): x for x in items}


def parse_entry(e, fix=None):
    hw = fix["headword"] if fix else e["hw"]
    hanja = re.search(r"[(\[]([^)\]]*)[)\]]", hw)
    homonym = re.search(r"(\d+)(?:\([^)]*\))?$", hw)
    pos = [POS_SYMBOLS[c] for c in e["pos"] if c in POS_SYMBOLS] or [TEXT_POS.get(e["pos"].strip(), e["pos"].strip())]

    raw = fix["raw"] if fix and "raw" in fix else join_lines(e["lines"])
    body = raw
    flags = []

    domain = None
    m = re.match(r"<([^>]+)>\s*", body)
    if m:
        domain, body = m.group(1), body[m.end():]

    examples, body = take_examples(body)

    # 고(옛 표기)는 지역 표시 [..] 뒤 마지막 문장: '[전역] 고 가ᄇᆡ얍다.' / '…가메기. 고가마귀.'
    old_form = []
    m = re.search(r"(?<=[\].])\s?고\s?([^\s.\[\]][^\[\]]*?)\.?\s*$", body)
    if m and "[" in body[:m.start()]:
        old_form, body = split_list(m.group(1)), body[:m.start() + 1]

    regions = []
    for r in REGION.findall(body):
        regions += [x for x in r.split() if x not in regions]
    body = REGION.sub(" ", body)

    short_form = None
    m = re.search(SHORT_FORM_MARK + r"\s*([^.\s]+)\.?", body)
    if m:
        short_form, body = m.group(1), body[:m.start()] + body[m.end():]

    see_also, synonyms = [], []
    for m in re.finditer(r"→\s*([^=→]+?)(?:\.(?=\s|$)|\s*$)", body):
        see_also += split_list(m.group(1))
    body = re.sub(r"→\s*([^=→]+?)(?:\.(?=\s|$)|\s*$)", " ", body)
    for m in re.finditer(r"=\s*([^=→]+?)(?:\.(?=\s|$)|\s*$)", body):
        synonyms += split_list(m.group(1))
    body = re.sub(r"=\s*([^=→]+?)(?:\.(?=\s|$)|\s*$)", " ", body)

    definition = re.sub(r"\s+", " ", body).strip()
    definition = re.sub(r"\s*([①-⑩])\s*$", "", definition)   # 뜻 없이 남은 번호
    if not definition:
        definition = None
        if not see_also and not synonyms:
            flags.append("뜻 없음")
    if PUA_LEFT.search((definition or "") + json.dumps(examples, ensure_ascii=False)):
        flags.append("남은 특수 글자")
    if re.search(r"[→=]", definition or ""):
        flags.append("참조 파싱 확인")
    if MISSING in hw + raw:
        flags.append("글자 빠짐")
    allowed = SECTION_ONSETS.get(e["section"], e["section"])
    if onset(hw) and onset(hw) not in allowed or hw.lstrip("-").startswith(MISSING):
        flags.append("첫 글자 빠짐 의심")

    return {
        "headword": hw,
        "lemma": lemma_of(hw),
        "homonym": int(homonym.group(1)) if homonym else None,
        "hanja": hanja.group(1) if hanja and not re.fullmatch(r"[-ㆍ]+", hanja.group(1)) else None,
        "pos": pos,
        "domain": domain,
        "definition": definition,
        "examples": examples,
        "regions": regions,
        "synonyms": synonyms,
        "see_also": see_also,
        "old_form": old_form,
        "short_form": short_form,
        "source": SOURCE,
        "page": e["page"],
        "raw": raw,
        "figure_captions": e.get("captions", []),
        "flags": flags,
        "corrected": bool(fix),          # PDF 그림을 보고 사람이 고친 항목
    }


def pick_sample(rows, size, seed):
    """검토용: 양식·어업 관련, 아래아, 용례, 참조, 어미·관용구를 골고루."""
    rng = random.Random(seed)
    groups = [
        [r for r in rows if r["domain"] == "어"],                               # 어업
        [r for r in rows if re.search(r"광어|넙치|물고기|고기|바다|물", r["definition"] or "")],
        [r for r in rows if "ᆞ" in r["headword"]],                               # 아래아
        [r for r in rows if r["examples"]],
        [r for r in rows if r["see_also"] and not r["definition"]],
        [r for r in rows if r["pos"][0] in ("어미", "관용구", "접두사")],
        [r for r in rows if r["flags"]],
    ]
    chosen, seen = [], set()
    per = max(1, size // len(groups))
    for g in groups:
        for r in rng.sample(g, min(per, len(g))):
            key = (r["headword"], r["page"])
            if key not in seen:
                seen.add(key)
                chosen.append(r)
    return chosen[:size]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("pdf")
    ap.add_argument("--pages", default="15-900", help="본문 쪽 범위 (기본 15-900)")
    ap.add_argument("--out", default=os.path.join(ROOT, "data", "raw", "jeju_words.jsonl"))
    ap.add_argument("--sample", default=os.path.join(ROOT, "data", "jeju_words.sample.jsonl"))
    ap.add_argument("--sample-size", type=int, default=70)
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("--glyphs", default=os.path.join(ROOT, "data", "jeju_glyphs.json"),
                    help="글자 그림 → 옛한글 표")
    ap.add_argument("--fixes", default=os.path.join(ROOT, "data", "jeju_words.fixes.json"),
                    help="PDF 그림을 보고 고친 값 (빠진 옛한글 글자)")
    args = ap.parse_args()

    first, last = (int(x) for x in args.pages.split("-"))
    stats = Counter()
    entries = split_entries(extract_lines(args.pdf, first, last, load_glyphs(args.glyphs), stats))
    fixes = load_fixes(args.fixes)
    rows = [parse_entry(e, fixes.pop((e["page"], e["hw"]), None)) for e in entries]
    if fixes:
        print("⚠ 적용 못 한 고침 (쪽·표제어가 안 맞음):", list(fixes))
    for n, r in enumerate(rows, 1):
        r["id"] = n

    for path, data in ((args.out, rows), (args.sample, pick_sample(rows, args.sample_size, args.seed))):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8") as f:
            for r in data:
                f.write(json.dumps(r, ensure_ascii=False) + "\n")

    pos = Counter(p for r in rows for p in r["pos"])
    flags = Counter(f for r in rows for f in r["flags"])
    print(f"항목 {len(rows)}개 → {args.out}")
    print(f"샘플 → {args.sample}")
    print("품사:", dict(pos.most_common()))
    print("용례 있는 항목:", sum(bool(r["examples"]) for r in rows),
          "· 참조만 있는 항목:", sum(bool(r["see_also"]) and not r["definition"] for r in rows),
          "· 아래아 표제어:", sum("ᆞ" in r["headword"] for r in rows))
    print("확인 필요 표시:", dict(flags) or "없음")
    print("사람이 고친 항목:", sum(r["corrected"] for r in rows))
    print(f"글자 그림 채움: {stats['glyph_known']}곳 · 표에 없어 □: {stats['glyph_unknown']}곳")


if __name__ == "__main__":
    main()
