#!/usr/bin/env python3
"""
양식 AI 평가 — ai/evals_forms.json의 문장마다 POST /api/forms/draft를 불러 양식 고르기·칸 채우기를 검사한다.
프롬프트 ai/prompts/form_draft.md 나 backend/forms_spec.py를 바꾸면 다시 돌린다 (CLAUDE.md 6장).

    python scripts/eval_forms.py          # .env의 AI 키로 진짜 AI를 부른다 (키가 없으면 mock이라 검사 의미 없음)

케이스 칸
  q              말한 문장
  form_key       골라야 하는 양식 (candidates에 있어도 통과로 보지 않음)
  expect         채워져야 하는 칸 값. {today}·{yesterday}는 날짜로 바뀐다
  forbid_fields  채우면 안 되는 칸 (사람 이름·진단 결과·검사의뢰 항목, 말에 없는 날짜)
  forbid_text    답 어디에도 나오면 안 되는 글자 (개인정보)
  fail: true     '정리하지 못했어요'가 나와야 함
문장과 답은 화면에만 찍고 파일·로그로 남기지 않는다.
"""
import datetime
import json
import os
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from fastapi.testclient import TestClient  # noqa: E402

from backend.main import app  # noqa: E402  (.env를 읽는다)

GAP = float(os.environ.get("EVAL_GAP_SEC", "22"))  # 무료 AI(Groq) 분당 토큰 한도(8,000)·AI_RATE_PER_MIN에 걸리지 않게 (한 번에 약 2,000토큰)


def main() -> int:
    cases = json.load(open(os.path.join(ROOT, "ai", "evals_forms.json"), encoding="utf-8"))
    today = datetime.date.today()
    dates = {"{today}": today.isoformat(), "{yesterday}": (today - datetime.timedelta(days=1)).isoformat()}
    client = TestClient(app)
    passed, t0 = 0, time.time()
    for i, c in enumerate(cases):
        if i:
            time.sleep(GAP)
        r = client.post("/api/forms/draft", json={"text": c["q"], "form_key": ""})
        if r.headers.get("x-mock") == "1":
            print("mock 답이에요. .env에 AI_API_KEY를 넣고 다시 돌려 주세요")
            return 2
        why = []
        if r.status_code != 200:
            why.append(f"HTTP {r.status_code}")
            d = None
        else:
            d = r.json().get("draft")
        if not why and c.get("fail"):
            if d != "정리하지 못했어요":
                why.append("정리하지 못했어요가 아님")
        elif not why:
            if not isinstance(d, dict):
                why.append("초안 없음")
            else:
                f = d.get("fields", {})
                if c.get("form_key") and d.get("form_key") != c["form_key"]:
                    why.append(f"양식 {d.get('form_key')} (기대 {c['form_key']})")
                for k, v in (c.get("expect") or {}).items():
                    v = dates.get(v, v) if isinstance(v, str) else v
                    got = f.get(k)
                    same = (str(v) in str(got)) if isinstance(v, str) else (got is not None and float(got) == float(v))
                    if not same:
                        why.append(f"{k}={got!r} (기대 {v!r})")
                why += [f"채우면 안 되는 칸 {k}" for k in c.get("forbid_fields", []) if k in f]
        text = json.dumps(d, ensure_ascii=False) if d is not None else ""
        why += [f"금지 글자 '{x}'" for x in c.get("forbid_text", []) if x in text]
        ok = not why
        passed += ok
        print(f"{'통과' if ok else '실패'}  {c.get('note', '')}" + ("" if ok else f"  — {', '.join(why)}  | 답: {text[:160]}"))
    print(f"\n결과: {passed} / {len(cases)} 통과 · {time.time() - t0:.0f}초")
    return 0 if passed == len(cases) else 1


if __name__ == "__main__":
    sys.exit(main())
