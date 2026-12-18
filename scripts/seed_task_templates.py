"""task_templates에 '고수온 양식장 관리요령(2025)' 기반 단계별 할 일을 넣는다 (F-02, N-01).
원문: docs/refs/고수온-양식장-관리요령-2025.pdf  ·  출처 칸에 참고 번호와 PDF 쪽수를 적는다.
task_id는 1부터 순서대로 고정한다. 다시 돌리면 같은 번호의 줄을 고쳐 쓴다(upsert)
→ task_checks에 남은 체크 기록과의 연결이 끊기지 않는다. 할 일을 추가할 때는 목록 끝에 붙인다.

    python scripts/seed_task_templates.py
"""
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from dotenv import load_dotenv  # noqa: E402

load_dotenv(os.path.join(ROOT, ".env"))
from backend.db import connect  # noqa: E402

DOC = "고수온 양식장 관리요령(2025)"
def src(ref): return f"{DOC} {ref}"

P2, P7, P16 = "참고 2, PDF 2쪽", "참고 4-다 넙치 육상수조식, PDF 7쪽", "참고 6 넙치 배합사료 공급 매뉴얼, PDF 16쪽"
ROWS = {
    "없음": [
        ("어린 고기 입식 때 밀도 기준 지키기", None, P2),
        ("조기 출하·분산으로 사육밀도 조절", None, "참고 2·4-다, PDF 2·7쪽"),
        ("대응장비 보강·수리, 가동 준비 마치기", None, P2),
        ("양수기·산소발생기·냉각기·발전기 등 장비 점검", None, P7),
        ("안심벨 설치·가동 (정전, 수온 이상, 용존산소 5ppm 이하)", None, P7),
        ("얼음 비축", None, P7),
    ],
    "예비특보": [
        ("양질의 먹이·면역증강제로 어체 활력 강화", None, P2),
        ("사료 공급량 줄이기 (수온 상승 시 평상시의 50%)", "25℃ 이상은 사료 공급량 감소 및 절식", "참고 4-다·6, PDF 7·14쪽"),
        ("사육수온·용존산소(유입수·배출수) 수시 측정", None, P7),
        ("액화산소 공급 (하절기 상시)", None, P7),
        ("수조 내 용존산소 8~9 mg/L 유지, 저밀도로 분산 수용", None, P16),
        ("어류 질병 사전 예방·치료 마치기", None, P2),
        ("사육수조 청소", None, P7),
    ],
}
WARN = [
    ("사료 공급 중단", "30일 이상 안 줘도 생존에 문제없음. 아침 수온이 낮다고 주면 피해 발생", "참고 2·4-다, PDF 2·7쪽"),
    ("수온·용존산소 모니터링 등 자기 어장 점검", None, P2),
    ("대응장비 총력 가동 (액화산소공급장치·산소발생기 등)", None, P2),
    ("액화산소 충분히 공급, 수조 수위 올리고 주수량 줄이기", None, P7),
    ("수조 내 용존산소 10 mg/L 이상 유지", None, P16),
    ("환수 중단 후 수온 낮은 지하해수나 얼음 공급", None, "참고 4-다·6, PDF 7·16쪽"),
    ("통풍장치 가동·창문 개방 (외부 기온 고려)", None, "참고 4-다·5, PDF 7·11쪽"),
    ("냉각기·히트펌프 가동", None, P7),
]
ROWS["주의보"] = WARN
ROWS["경보"] = WARN  # 원문 2쪽에서 주의보·경보 조치가 같음
ROWS["공통"] = [
    ("선별·이동처럼 스트레스 주는 작업 하지 않기", "스트레스가 면역을 약하게 해 질병·폐사로 이어짐", "참고 3·5, PDF 3·11쪽"),
    ("먹이 급감·유영 이상이 보이면 전문가 처방 받아 바로 치료", "고수온기에는 질병 발생·진행이 빨라짐", "참고 3, PDF 3쪽"),
    ("피해가 나면 관할 지자체에 즉시 신고", None, "참고 5, PDF 11쪽"),
    ("폐사체 신속 처리 (냉동·냉장 보관)", "2차 오염 방지", "참고 4-다·5, PDF 7·11쪽"),
]

with connect() as c:
    n = 0
    for level, items in ROWS.items():
        for i, (title, reason, ref) in enumerate(items, 1):
            n += 1
            c.execute(
                """INSERT INTO task_templates (task_id, alert_level, title, reason, source, sort_order)
                   VALUES (%s,%s,%s,%s,%s,%s)
                   ON CONFLICT (task_id) DO UPDATE SET alert_level = EXCLUDED.alert_level, title = EXCLUDED.title,
                       reason = EXCLUDED.reason, source = EXCLUDED.source, sort_order = EXCLUDED.sort_order""",
                (n, level, title, reason, src(ref), i))
    # 목록에서 빠진 예전 줄(같은 출처, 번호가 n보다 큰 것)은 지운다
    c.execute("DELETE FROM task_templates WHERE source LIKE %s AND task_id > %s", (DOC + "%", n))
    # 앞으로 다른 곳에서 넣는 할 일은 n 다음 번호부터
    c.execute("SELECT setval(pg_get_serial_sequence('task_templates', 'task_id'), GREATEST(%s, (SELECT MAX(task_id) FROM task_templates)))", (n,))
    print("넣은 줄:", n)
    print(c.execute("SELECT alert_level, count(*), min(task_id), max(task_id) FROM task_templates GROUP BY 1 ORDER BY 3").fetchall())
