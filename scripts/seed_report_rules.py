"""
F-05 신고 안내 규칙을 report_rules 표에 넣는다. 근거 조문 원문은 docs/refs/에 있다.
실행: python scripts/seed_report_rules.py   (여러 번 돌려도 같은 결과, rule_id 1~N 고정)
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from dotenv import load_dotenv  # noqa: E402

load_dotenv(".env")
from backend.db import connect  # noqa: E402

# (office, deadline_rule, days_after_end, docs, source, verified)  — 순서 = 화면에 보이는 순서
RULES = [
    ("읍·면·동", "지체 없이", None,
     ["어업피해발생신고서(요령 별지 제1호서식)"],
     "「어업재해 피해조사·보고 및 복구지원 요령」 제6조제1항 (해양수산부예규 제230호)", True),
    ("시·군·구", "재난 종료 후 10일 이내", 10,
     ["자연재난 피해신고서(규정 별지 제1호서식)",
      "어류 등의 입식 및 출하·판매 신고서(규정 별지 제2호서식)",
      "매매전표",
      "수산종자 구입·생산 관련 서류"],
     "「자연재난 구호 및 복구 비용 부담기준 등에 관한 규정」 제9조제2항·제3항. "
     "재난 전에 입식(20일 이내)·출하 신고(다음 달 5일까지)를 해 둔 경우에만 지원(같은 조 제4항)", True),
    ("수협 (고수온 특약 가입 시)", "사고 접수 기한 확인 필요", None,
     [],
     "수협 양식수산물재해보험 고수온원인 수산물 손해담보특약: 손해발생일부터 30일 이내 손해를 보상, "
     "지자체 또는 합동피해조사반의 고수온 인정 필요. 접수 기한·서류는 약관 확인 필요. "
     "보험금이 재난지원금보다 적으면 차액을 지원할 수 있음(농어업재해대책법 제4조제1항)", False),
]

with connect() as c:
    for i, (office, rule, days, docs, source, ok) in enumerate(RULES, start=1):
        c.execute(
            """INSERT INTO report_rules (rule_id, office, deadline_rule, days_after_end, docs, source, verified)
               VALUES (%s, %s, %s, %s, %s, %s, %s)
               ON CONFLICT (rule_id) DO UPDATE SET office = EXCLUDED.office, deadline_rule = EXCLUDED.deadline_rule,
                   days_after_end = EXCLUDED.days_after_end, docs = EXCLUDED.docs,
                   source = EXCLUDED.source, verified = EXCLUDED.verified""",
            (i, office, rule, days, docs, source, ok),
        )
    c.execute("DELETE FROM report_rules WHERE rule_id > %s", (len(RULES),))
    c.execute("SELECT setval(pg_get_serial_sequence('report_rules', 'rule_id'), %s)", (len(RULES),))
    c.commit()
print(f"report_rules {len(RULES)}개 넣음")
