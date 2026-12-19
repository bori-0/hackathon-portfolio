"""
관리자(기관·운영진) 통계 API — 어가 기록(rec_*·tanks·task_checks)을 권역·주·월로 묶어서만 내보낸다.
    GET /api/admin/stats?data=demo     시연용 가상 어가(farms.is_demo)만 (지금 기본)
    GET /api/admin/stats?data=real     실제 어가 — .env에 ADMIN_PIN이 있어야 열림 (없으면 403)
규칙 (관리자 M-08·M-10, docs/admin-dashboard.md)
- 통계 동의(farms.stats_consent = true) 어가만 센다. 동의 현황 자체만 전체 어가로 센다
- 권역(관할 관측소)에 동의 어가가 3곳 미만이면 그 권역 값은 숨김 (hidden)
- 어가 이름·번호·주소는 응답에 넣지 않는다
- 판정(특보 단계)은 실측 바다 수온으로 코드가 한 것 (water.judge_days)
연결 약속: project.json api에 아직 없음 (기획에 추가 요청) — 관리자 전용
"""
import datetime as dt
import os
import threading
import time
from collections import defaultdict

from fastapi import APIRouter, Header, HTTPException

from .. import water
from ..db import connect
from .admin_water import _check_pin

router = APIRouter()

PERIOD = (dt.date(2026, 6, 22), dt.date(2026, 9, 27))  # 여름 14주 (시연 데이터 기간)
YEAR = 2026
SMALL_GROUP = 3
REGIONS = ["제주", "서귀포", "성산포", "모슬포", "추자도"]  # 관측소 권역 (화면 순서)
SYMPTOMS = ["수면 부유", "먹이 거부", "체색 변화", "출혈", "기타"]
TEMP_BINS = [(None, 24, "<24"), (24, 25, "24"), (25, 26, "25"), (26, 27, "26"), (27, 28, "27"),
             (28, 29, "28"), (29, 30, "29"), (30, None, "30+")]  # 수조 수온 ℃
CARE_GROUPS = [(0, 0.5, "절반 미만"), (0.5, 0.8, "50~80%"), (0.8, 1.01, "80% 이상")]
SOURCE = {
    "demo": "시연용 가상 어가 기록 (실제 어가 아님) · 바다 수온과 특보 단계는 2026년 여름 실측(국립해양조사원)으로 앱이 계산",
    "real": "어가 기록 (통계 동의 어가만) · 특보 단계는 하루 최고 수온으로 앱이 계산",
}
CACHE_SEC = 600
_cache: dict = {}
_lock = threading.Lock()


def _week(d: dt.date) -> int:
    return (d - PERIOD[0]).days // 7


def _weeks() -> list[str]:
    n = _week(PERIOD[1]) + 1
    return [f"{(PERIOD[0] + dt.timedelta(days=7 * i)).month}/{(PERIOD[0] + dt.timedelta(days=7 * i)).day}" for i in range(n)]


def _bin(t: float, table) -> int | None:
    for i, (lo, hi, _) in enumerate(table):
        if (lo is None or t >= lo) and (hi is None or t < hi):
            return i
    return None


def compute(demo: bool) -> dict:
    p0, p1 = PERIOD
    with connect() as c:
        farms = c.execute("select farm_id, region, stats_consent from farms where is_demo = %s and not is_test", (demo,)).fetchall()
        region_of = {f["farm_id"]: water.STATIONS[water.station_for(f["region"])] for f in farms}
        ids = [f["farm_id"] for f in farms if f["stats_consent"]]
        per_region = defaultdict(int)
        for i in ids:
            per_region[region_of[i]] += 1
        hidden = {r for r in REGIONS if per_region[r] < SMALL_GROUP}

        q = lambda sql, *a: c.execute(sql, (ids, *a)).fetchall()  # noqa: E731
        mort = q("select farm_id, record_date d, dead_count n, symptom_note s from rec_mortality where farm_id = any(%s)")
        care = q("select farm_id, record_date d, avg(water_temp) t from rec_daily_care where farm_id = any(%s) "
                 "and record_date between %s and %s and water_temp is not null group by 1, 2", p0, p1)
        checks = q("select farm_id, check_date d, done from task_checks where farm_id = any(%s) and check_date between %s and %s", p0, p1)
        damage = q("select farm_id, reported_date, receipt_confirmed from rec_damage_report where farm_id = any(%s)")
        stock = {r["farm_id"]: int(r["n"] or 0) for r in q("select farm_id, sum(current_count) n from tanks where farm_id = any(%s) group by 1")}
        stocking = q("select extract(month from stocked_date)::int m, sum(fish_count) n from rec_stocking where farm_id = any(%s) "
                     "and extract(year from stocked_date) = %s group by 1", YEAR)
        shipment = q("select extract(month from shipped_date)::int m, sum(fish_count) n from rec_shipment where farm_id = any(%s) "
                     "and extract(year from shipped_date) = %s group by 1", YEAR)
        fill = c.execute("""select '폐사일지 (크기)' k, count(*) n, count(size_class) ok from rec_mortality where farm_id = any(%(ids)s)
            union all select '사육관리일지 (용존산소)', count(*), count(dissolved_oxygen) from rec_daily_care where farm_id = any(%(ids)s)
            union all select '입식일지 (신고일)', count(*), count(reported_date) from rec_stocking where farm_id = any(%(ids)s)
            union all select '출하일지 (신고일)', count(*), count(reported_date) from rec_shipment where farm_id = any(%(ids)s)
            union all select '어업피해신고서 (신고일)', count(*), count(reported_date) from rec_damage_report where farm_id = any(%(ids)s)
            union all select '어병관리대장 (진단 결과)', count(*), count(diagnosis) from rec_disease where farm_id = any(%(ids)s)""",
                                       {"ids": ids}).fetchall()
        sea_rows = c.execute(
            "select station_code, (observed_at at time zone 'Asia/Seoul')::date d, max(water_temp) t from water_obs "
            "where observed_at >= %s and observed_at < %s and " + water.VALID_SQL + " group by 1, 2",
            (p0, p1 + dt.timedelta(days=1))).fetchall()

    weeks = _weeks()
    nw = len(weeks)
    # 실측 바다 수온 → 권역별 날짜 단계
    sea, level = {}, {}
    for code, name in water.STATIONS.items():
        daily = sorted((r["d"], float(r["t"])) for r in sea_rows if r["station_code"] == code)
        for d, t, lv in water.judge_days(daily):
            sea[(name, d)], level[(name, d)] = t, lv
    alert_weeks = {r: sorted({_week(d) for (rr, d), lv in level.items() if rr == r and lv in ("주의보", "경보") and 0 <= _week(d) < nw}) for r in REGIONS}  # 띠 = 주의보·경보 (28℃)

    # ① 권역별 주별 폐사 (마릿수)
    wk = {r: [0] * nw for r in REGIONS}
    sym_heat = {r: [0] * nw for r in REGIONS}
    sym_total = defaultdict(int)
    farm_day_dead = defaultdict(int)
    for m in mort:
        r = region_of[m["farm_id"]]
        farm_day_dead[(m["farm_id"], m["d"])] += m["n"]
        if p0 <= m["d"] <= p1:
            w = _week(m["d"])
            wk[r][w] += m["n"]
            if m["s"]:
                sym_heat[r][w] += m["n"]  # 증상이 적힌 폐사 마릿수
                sym_total[m["s"] if m["s"] in SYMPTOMS else "기타"] += 1
    regions = [{"name": r, "farms": per_region[r], "hidden": r in hidden, "values": None if r in hidden else wk[r],
                "alert_weeks": alert_weeks[r]} for r in REGIONS]

    # ② 신고 진행 (피해 기록 → 읍·면·동 신고 → 접수 확인). 시·군·구 신고는 칸 없음
    steps = [{"label": "피해 기록 어가", "value": len({d["farm_id"] for d in damage})},
             {"label": "읍·면·동 신고", "value": len({d["farm_id"] for d in damage if d["reported_date"]})},
             {"label": "접수 확인", "value": len({d["farm_id"] for d in damage if d["receipt_confirmed"]})},
             {"label": "시·군·구 신고", "value": None, "note": "칸 없음 (재난 종료일·시 신고일)"}]

    # ③ 바다 − 수조 (주 평균), 수조 수온 구간별 폐사율, 할 일 이행 구간별 폐사율
    diff = [[] for _ in range(nw)]
    bins = [[0, 0] for _ in TEMP_BINS]  # [폐사, 어가·일]
    for r in care:
        f, d, t = r["farm_id"], r["d"], float(r["t"])
        s = sea.get((region_of[f], d))
        if s is not None:
            diff[_week(d)].append(t - s)
        b = _bin(t, TEMP_BINS)
        if b is not None and stock.get(f):
            bins[b][0] += farm_day_dead.get((f, d), 0) / stock[f] * 10000
            bins[b][1] += 1
    done = defaultdict(lambda: [0, 0])
    alert_dead = defaultdict(lambda: [0.0, 0])
    alert_days = defaultdict(set)
    for ck in checks:
        done[ck["farm_id"]][0] += ck["done"]
        done[ck["farm_id"]][1] += 1
        alert_days[ck["farm_id"]].add(ck["d"])
    for f, days in alert_days.items():
        if stock.get(f):
            alert_dead[f] = [sum(farm_day_dead.get((f, d), 0) for d in days) / stock[f] * 10000 / len(days), len(days)]
    groups = [[0.0, 0] for _ in CARE_GROUPS]
    for f, (ok, n) in done.items():
        g = _bin(ok / n, CARE_GROUPS)
        if g is not None and f in alert_dead:
            groups[g][0] += alert_dead[f][0]
            groups[g][1] += 1

    # ⑤ 월별 들어온 것·나간 것, 월말 보유 (올해 누적)
    m_in = defaultdict(int, {r["m"]: int(r["n"] or 0) for r in stocking})
    m_ship = defaultdict(int, {r["m"]: int(r["n"] or 0) for r in shipment})
    m_dead = defaultdict(int)
    for m in mort:
        if m["d"].year == YEAR:
            m_dead[m["d"].month] += m["n"]
    months, held, cum = [], [], 0
    for m in range(1, 13):
        out = m_ship[m] + m_dead[m]
        cum += m_in[m] - out
        months.append({"in": m_in[m], "out": out, "ship": m_ship[m], "dead": m_dead[m]})
        held.append(cum)

    consent_all = {"동의": sum(1 for f in farms if f["stats_consent"] is True),
                   "동의 안 함": sum(1 for f in farms if f["stats_consent"] is False),
                   "아직 안 물어봄": sum(1 for f in farms if f["stats_consent"] is None)}
    return {
        "data": "demo" if demo else "real",
        "period": {"from": p0.isoformat(), "to": p1.isoformat(), "weeks": weeks},
        "farms": {"total": len(farms), "counted": len(ids), "per_region": {r: per_region[r] for r in REGIONS},
                  "hidden_regions": sorted(hidden), "small_group": SMALL_GROUP},
        "mort_weekly": {"unit": "마리", "regions": regions},
        "report_steps": steps,
        "sea_tank_diff": {"unit": "℃ (수조 − 바다)", "values": [round(sum(v) / len(v), 2) if v else None for v in diff]},
        "temp_mort_rate": {"unit": "1만 마리당 하루 폐사", "cats": [b[2] for b in TEMP_BINS],
                           "values": [round(s / n, 1) if n else None for s, n in bins], "n": [n for _, n in bins]},
        "care_groups": {"unit": "특보 날 1만 마리당 하루 폐사", "cats": [g[2] for g in CARE_GROUPS],
                        "values": [round(s / n, 1) if n else None for s, n in groups], "n": [n for _, n in groups]},
        "symptom_heat": {"rows": REGIONS, "cols": weeks, "hidden": sorted(hidden),
                         "unit": "어가당 마릿수",
                         "values": [None if r in hidden else [round(x / per_region[r], 1) for x in sym_heat[r]] for r in REGIONS]},
        "symptom_kinds": {"cats": SYMPTOMS, "values": [sym_total[s] for s in SYMPTOMS], "note": "증상 분류는 문서의 예시 목록 (기획 확정 전)"},
        "flow_monthly": {"unit": "마리", "months": months},
        "stock_monthly": {"unit": "마리", "values": held, "note": "올해 입식 − 출하 − 폐사 누적"},
        "completeness": [{"label": r["k"], "pct": round(100 * r["ok"] / r["n"]) if r["n"] else None, "n": r["n"]} for r in fill],
        "consent": consent_all,
        "source": SOURCE["demo" if demo else "real"],
        "computed_at": water.now_iso(),
    }


@router.get("/api/admin/stats")
def admin_stats(data: str = "demo", x_admin_pin: str | None = Header(default=None)):
    _check_pin(x_admin_pin)
    if data not in ("demo", "real"):
        raise HTTPException(400, "data는 demo · real 중 하나예요")
    if data == "real" and not os.environ.get("ADMIN_PIN"):
        raise HTTPException(403, "실제 어가 통계는 ADMIN_PIN을 켜야 볼 수 있어요")
    with _lock:
        hit = _cache.get(data)
        if hit and time.time() - hit[0] < CACHE_SEC:
            return hit[1]
    try:
        out = compute(data == "demo")
    except Exception:  # noqa: BLE001 — DB 오류 내용(주소 등)을 내보내지 않는다
        raise HTTPException(503, "통계를 불러오지 못했어요 (확인 필요)") from None
    with _lock:
        _cache[data] = (time.time(), out)
    return out
