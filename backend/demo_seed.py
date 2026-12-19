"""시연용 가상 데이터 만들기 — 관리자 통계(여러 어가·여러 지역)와 어민 앱 대표 계정 '제주수산'.

    python -m backend.demo_seed --water        2026 여름 실측 바다 수온 받기 (국립해양조사원, 실데이터)
    python -m backend.demo_seed                 가상 어가와 기록 만들기 (지우고 다시 만듦, 여러 번 돌려도 같은 결과)
    python -m backend.demo_seed --clear         가상 데이터만 지우기

규칙
- 바다 수온은 실측이고, 어가와 기록은 전부 가상이다. 가상 어가는 farms.is_demo = true 로 표시하고
  통계 화면은 '시연용 가상 데이터'라고 늘 같이 보여 준다. 실제 통계에는 섞지 않는다
- 어가 이름·주소·전화번호 같은 개인정보는 만들지 않는다 (주소는 읍·면까지만, 이름은 '시연 어가 NN')
- 판정(특보 단계)은 코드가 실측 수온으로 한 것만 쓰고, 기록은 매핑 문서의 표(rec_*·tanks·task_checks·farm_records)에만 넣는다
- 대표 계정 제주수산은 farm_id 1 (연결 약속 예시가 farm_id 1)
"""
import argparse
import datetime as dt
import math
import random

from dotenv import load_dotenv

load_dotenv()
from . import water  # noqa: E402
from .db import connect  # noqa: E402

SUMMER_FROM = dt.date(2026, 6, 22)   # 월요일
SUMMER_TO = dt.date(2026, 9, 27)     # 14주
TODAY = dt.date(2026, 12, 18)        # 제주수산 최근 기록의 끝 (만든 날 기준)
SEED = 20261219

MAIN_FARM_ID = 1
MAIN_FARM = ("제주수산", "제주특별자치도 서귀포시 대정읍")

# 가상 어가가 있는 읍·면과 수 (관측소 권역별). 추자는 2곳이라 통계에서 '3곳 미만 숨김'이 보이는 예
DEMO_AREAS = [
    ("제주특별자치도 서귀포시 대정읍", 4), ("제주특별자치도 제주시 한림읍", 4), ("제주특별자치도 제주시 한경면", 3),
    ("제주특별자치도 서귀포시 안덕면", 2),
    ("제주특별자치도 서귀포시 성산읍", 3), ("제주특별자치도 제주시 구좌읍", 3), ("제주특별자치도 서귀포시 표선면", 2),
    ("제주특별자치도 서귀포시 남원읍", 2), ("제주특별자치도 서귀포시 서귀동", 2), ("제주특별자치도 서귀포시 중문동", 1),
    ("제주특별자치도 제주시 애월읍", 3), ("제주특별자치도 제주시 조천읍", 2),
    ("제주특별자치도 제주시 추자면", 2),
]
SYMPTOMS = ["수면 부유", "먹이 거부", "체색 변화", "출혈", "기타"]  # 문서의 예시 항목 (분류 목록은 기획 확정 전)


# ---------- 실측 바다 수온 (여름) ----------

def backfill_water(start=SUMMER_FROM, end=SUMMER_TO):
    """관측소마다 받고 바로 저장 (연결을 오래 붙잡지 않음, 이미 있는 날은 건너뜀)."""
    days = [start + dt.timedelta(days=i) for i in range((end - start).days + 1)]
    with connect() as c:
        have = {(r["station_code"], r["d"]) for r in c.execute(
            "select station_code, (observed_at at time zone 'Asia/Seoul')::date d from water_obs "
            "where observed_at >= %s and observed_at < %s group by 1, 2 having count(*) >= 20",
            (start, end + dt.timedelta(days=1))).fetchall()}
    for code in water.STATIONS:
        rows, errors = [], 0
        for d in days:
            if (code, d) in have:
                continue
            try:
                rows += water.fetch_day(code, d)
            except RuntimeError:
                errors += 1
        if rows:
            with connect() as c, c.cursor() as cur:
                cur.executemany(
                    "insert into water_obs (station_code, station_name, observed_at, water_temp, salinity) "
                    "values (%(code)s, %(name)s, %(at)s, %(temp)s, %(sal)s) "
                    "on conflict (station_code, observed_at) do update set water_temp = excluded.water_temp, "
                    "salinity = excluded.salinity, fetched_at = now()", rows)
        print(f"{water.STATIONS[code]}: {len(rows)}줄 저장, 실패 {errors}일", flush=True)


def daily_sea(c) -> dict:
    """{(관측소, 날짜): 하루 최고 수온} — 여름 기간 + 최근."""
    rows = c.execute(
        "select station_code, (observed_at at time zone 'Asia/Seoul')::date d, max(water_temp) t from water_obs "
        "where " + water.VALID_SQL + " and ((observed_at >= %s and observed_at < %s) or observed_at > now() - interval '40 days') "
        "group by 1, 2", (SUMMER_FROM, SUMMER_TO + dt.timedelta(days=1))).fetchall()
    return {(r["station_code"], r["d"]): float(r["t"]) for r in rows}


# ---------- 가상 어가·기록 ----------
TABLES = ["rec_mortality", "rec_daily_care", "rec_stocking", "rec_shipment", "rec_damage_report", "rec_disease",
          "rec_disease_test_request", "rec_medicine", "tanks", "farm_records"]


def clear(c) -> list[int]:
    """가상 어가의 기록을 지운다. 가상 어가 줄(farms)은 남겨 번호를 지킨다. 제주수산 할 일 체크는 만든 기간만 지움."""
    ids = [r["farm_id"] for r in c.execute("select farm_id from farms where is_demo").fetchall()]
    if ids:
        for t in TABLES:
            c.execute(f"delete from {t} where farm_id = any(%s)", (ids,))
        c.execute("delete from task_checks where farm_id = any(%s) and farm_id <> %s", (ids, MAIN_FARM_ID))
        c.execute("delete from task_checks where farm_id = %s and check_date between %s and %s",
                  (MAIN_FARM_ID, SUMMER_FROM, SUMMER_TO))
    return ids


def ensure_farms(c, rnd) -> list[dict]:
    c.execute("update farms set farm_name = %s, region = %s, tank_type = '육상 수조식', is_demo = true, stats_consent = true "
              "where farm_id = %s", (*MAIN_FARM, MAIN_FARM_ID))
    if not c.execute("select 1 from farms where farm_id = %s", (MAIN_FARM_ID,)).fetchone():
        c.execute("insert into farms (farm_id, farm_name, region, tank_type, is_demo, stats_consent) "
                  "values (%s, %s, %s, '육상 수조식', true, true)", (MAIN_FARM_ID, *MAIN_FARM))
    farms = [{"farm_id": MAIN_FARM_ID, "name": MAIN_FARM[0], "region": MAIN_FARM[1]}]
    n = 0
    for region, k in DEMO_AREAS:
        for _ in range(k):
            n += 1
            name = f"시연 어가 {n:02d}"
            consent = None if n % 5 == 0 else False if n % 11 == 0 else True  # 고정: 동의 안 함·아직 안 물어봄이 조금씩
            r = c.execute("select farm_id from farms where farm_name = %s and is_demo", (name,)).fetchone()
            if r:
                c.execute("update farms set region = %s, stats_consent = %s where farm_id = %s", (region, consent, r["farm_id"]))
                fid = r["farm_id"]
            else:
                fid = c.execute("insert into farms (farm_name, region, tank_type, is_demo, stats_consent) "
                                "values (%s, %s, '육상 수조식', true, %s) returning farm_id", (name, region, consent)).fetchone()["farm_id"]
            farms.append({"farm_id": fid, "name": name, "region": region})
    c.execute("select setval(pg_get_serial_sequence('farms', 'farm_id'), (select max(farm_id) from farms))")
    return farms


def level_days(sea: dict) -> dict:
    """{(관측소, 날짜): 단계} — 앱 판정 그대로 (하루 최고 수온, 28℃ 3일 이상 = 경보)."""
    out = {}
    for code in water.STATIONS:
        daily = sorted((d, t) for (cc, d), t in sea.items() if cc == code)
        for d, t, lv in water.judge_days(daily):
            out[(code, d)] = lv
    return out


def sea_at(sea, code, d):
    for k in range(4):  # 하루 빠진 날은 가까운 날 값
        for dd in (d - dt.timedelta(days=k), d + dt.timedelta(days=k)):
            if (code, dd) in sea:
                return sea[(code, dd)]
    return None


def build(c, rnd, farms, sea, levels, templates):
    rows = {t: [] for t in TABLES + ["task_checks"]}
    summer = [SUMMER_FROM + dt.timedelta(days=i) for i in range((SUMMER_TO - SUMMER_FROM).days + 1)]
    recent = [TODAY - dt.timedelta(days=i) for i in range(17, -1, -1)]
    for f in farms:
        fid, main = f["farm_id"], f["farm_id"] == MAIN_FARM_ID
        code = water.station_for(f["region"])
        care = 0.9 if main else rnd.uniform(0.25, 0.98)        # 할 일 이행 정도
        cool = rnd.uniform(0.2, 1.6)                             # 수조가 바다보다 낮은 정도 (지하해수·냉각기)
        ntank = 6 if main else rnd.randint(5, 11)
        tanks = []
        for i in range(ntank):
            cnt = rnd.randint(3000, 9000)
            tanks.append({"no": f"{i + 1}번", "count": cnt, "w": round(rnd.uniform(250, 950), 1),
                          "stocked": dt.date(2026, 1, 5) + dt.timedelta(days=rnd.randint(0, 160))})
        stock = sum(t["count"] for t in tanks)

        # 입식: 수조마다 입식일에 한 번 + 가을에 일부 / 출하: 큰 수조는 여름 전(조기)과 가을
        for t in tanks:
            rows["rec_stocking"].append((fid, t["stocked"], t["no"], t["count"] + rnd.randint(200, 900), rnd.choice(["치어 5cm", "치어 7cm", "치어 10cm"]),
                                         "가상 종묘장", rnd.random() < 0.9, t["stocked"] + dt.timedelta(days=rnd.randint(2, 25)) if rnd.random() < 0.93 else None))
            if t["w"] > 600:
                when = dt.date(2026, 7, 1) + dt.timedelta(days=rnd.randint(0, 40)) if rnd.random() < 0.5 else dt.date(2026, 10, 1) + dt.timedelta(days=rnd.randint(0, 60))
                n = int(t["count"] * rnd.uniform(0.3, 0.6))
                rows["rec_shipment"].append((fid, when, t["no"], n, round(n * t["w"] / 1000, 1), "가상 거래처", rnd.random() < 0.95,
                                             dt.date(when.year + (when.month == 12), when.month % 12 + 1, rnd.randint(1, 5)) if rnd.random() < 0.9 else None))
        for m in range(8, 12):
            if rnd.random() < 0.35:
                t = rnd.choice(tanks)
                d = dt.date(2026, m, rnd.randint(1, 28))
                rows["rec_stocking"].append((fid, d, t["no"], rnd.randint(2000, 6000), "치어 7cm", "가상 종묘장", True, d + dt.timedelta(days=rnd.randint(3, 18))))

        # 여름: 매일 수조 수온·용존산소, 특보 날 할 일 체크, 폐사
        first_big, total_dead = None, 0
        for d in summer:
            s = sea_at(sea, code, d)
            if s is None:
                continue
            lv = levels.get((code, d), "없음")
            tank_t = round(s - cool * (1 + 0.25 * max(0, s - 25)) + rnd.gauss(0, 0.3), 1)  # 더울수록 냉각기·지하해수를 더 씀
            do = round(max(4.0, 9.2 - max(0, tank_t - 24) * 0.55 * (1.4 - care) + rnd.gauss(0, 0.4)), 2)
            for t in tanks[:2]:
                rows["rec_daily_care"].append((fid, d, t["no"], tank_t, do, rnd.choice(["맑음", "맑음", "약간 탁함"]),
                                               "고수온" if lv != "없음" else None, None, "가상"))
            done_rate = 0.0
            if lv != "없음":
                ts = templates.get(lv, []) + templates.get("공통", [])
                done = [rnd.random() < care for _ in ts]
                done_rate = sum(done) / max(1, len(done))
                rows["task_checks"] += [(fid, tid, d, ok) for tid, ok in zip(ts, done)]
            # 하루 폐사율: 수온이 높을수록, 할 일을 덜 할수록 늘어남 (가상 모형)
            rate = min(0.01, 0.00012 * math.exp(0.85 * max(0, tank_t - 24.5)) * (2.1 - 1.8 * (done_rate if lv != "없음" else care)))
            dead = int(round(rnd.gauss(stock * rate, math.sqrt(stock * rate) + 0.5)))
            if dead <= 0:
                continue
            total_dead += dead
            if first_big is None and dead > stock * 0.002:
                first_big = d
            parts = rnd.sample(tanks, k=min(len(tanks), rnd.randint(1, 3)))
            for t in parts:
                n = max(1, dead // len(parts))
                hot = tank_t >= 26
                sym = rnd.choices(SYMPTOMS, [5, 4, 2, 1, 1] if hot else [1, 2, 2, 2, 3])[0]
                size = rnd.choices(["큰고기", "작은고기", None], [6, 3, 1])[0]
                rows["rec_mortality"].append((fid, d, t["no"], n, size, sym, "산소 공급 늘림" if hot else None, tank_t, "가상"))
                if sym == "출혈" and rnd.random() < 0.25:
                    rows["rec_disease"].append((fid, d, t["no"], "출혈", None, None, f"수조 {tank_t}℃", "격리·소독", "관찰 중"))
        if first_big and total_dead > stock * 0.01:
            rep = rnd.random() < 0.82
            rows["rec_damage_report"].append((fid, first_big + dt.timedelta(days=rnd.randint(0, 4)) if rep else None,
                                              f.get("region").split()[-1] + " 사무소", first_big, None, total_dead, "큰고기",
                                              "고수온", "수온 기록·사진", rep and rnd.random() < 0.75, "가상"))
        if any(r[0] == fid for r in rows["rec_disease"]) and rnd.random() < 0.6:
            rows["rec_disease_test_request"].append((fid, f"{stock}마리", "출혈, 수면 부유", "수조 1~2개", f"{total_dead}마리 (여름)",
                                                     ["세균성·곰팡이성"], SUMMER_FROM + dt.timedelta(days=rnd.randint(40, 80))))

        # 지금 수조 현황 (양어현황판)
        last_sea = sea_at(sea, code, TODAY)
        for t in tanks:
            rows["tanks"].append((fid, t["no"], t["count"], t["w"], t["stocked"],
                                  round(last_sea - cool, 1) if last_sea else None, rnd.randint(0, 6), TODAY))

        if main:  # 제주수산: 최근 기록과 말로 기록
            for d in recent:
                s = sea_at(sea, code, d)
                for t in tanks[:2]:
                    rows["rec_daily_care"].append((fid, d, t["no"], round(s - cool, 1) if s else None, round(rnd.uniform(8.2, 9.4), 2), "맑음", None, None, "제주수산"))
            say = [(dt.date(2026, 8, 8), "폐사", 42, "3번 수조 큰고기 42마리 폐사, 수면에 떠 있었음", "오늘 삼번 수조에서 큰 거 마흔두 마리 죽었어"),
                   (dt.date(2026, 8, 8), "대응", None, "액화산소 공급 늘리고 사료 공급 중단", "산소 더 틀고 밥은 안 줬어"),
                   (dt.date(2026, 8, 10), "폐사", 18, "2번 수조 18마리 폐사, 먹이 거부", "이번 수조 열여덟 마리 죽언, 밥을 안 먹어"),
                   (TODAY - dt.timedelta(days=2), "할 일", None, "양수기·산소발생기 점검 마침", "양수기랑 산소발생기 점검 다 했어"),
                   (TODAY, "기타", None, "1번 수조 물 색 맑음, 특이사항 없음", "일번 수조 물 괜찮아")]
            rows["farm_records"] += [(fid, d, k, n, ct, raw) for d, k, n, ct, raw in say]
    return rows


INSERT = {
    "rec_stocking": "insert into rec_stocking (farm_id, stocked_date, tank_no, fish_count, size, supplier, health_cert_checked, reported_date) values (%s,%s,%s,%s,%s,%s,%s,%s)",
    "rec_shipment": "insert into rec_shipment (farm_id, shipped_date, tank_no, fish_count, weight_kg, buyer, withdrawal_checked, reported_date) values (%s,%s,%s,%s,%s,%s,%s,%s)",
    "rec_daily_care": "insert into rec_daily_care (farm_id, record_date, tank_no, water_temp, dissolved_oxygen, water_color, special_note, dead_removed, author) values (%s,%s,%s,%s,%s,%s,%s,%s,%s)",
    "task_checks": "insert into task_checks (farm_id, task_id, check_date, done) values (%s,%s,%s,%s)",
    "rec_mortality": "insert into rec_mortality (farm_id, record_date, tank_no, dead_count, size_class, symptom_note, action, water_temp, author) values (%s,%s,%s,%s,%s,%s,%s,%s,%s)",
    "rec_disease": "insert into rec_disease (farm_id, onset_date, tank_no, symptom, diagnosis, diagnosed_by, environment, action, progress) values (%s,%s,%s,%s,%s,%s,%s,%s,%s)",
    "rec_damage_report": "insert into rec_damage_report (farm_id, reported_date, office, damage_date, tank_no, damage_count, size_class, cause, attachments, receipt_confirmed, author) values (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)",
    "rec_disease_test_request": "insert into rec_disease_test_request (farm_id, culture_amount, main_symptoms, sick_amount_period, dead_amount_period, test_items, request_date) values (%s,%s,%s,%s,%s,%s,%s)",
    "tanks": "insert into tanks (farm_id, tank_no, current_count, avg_weight_g, stocked_date, recent_water_temp, recent_dead_count, updated_date) values (%s,%s,%s,%s,%s,%s,%s,%s)",
    "farm_records": "insert into farm_records (farm_id, record_date, kind, fish_count, content, raw_text) values (%s,%s,%s,%s,%s,%s)",
}


def seed():
    rnd = random.Random(SEED)
    with connect() as c:
        clear(c)
        farms = ensure_farms(c, rnd)
        sea = daily_sea(c)
        if not any(SUMMER_FROM <= d <= SUMMER_TO for _, d in sea):
            raise SystemExit("여름 바다 수온이 없어요 → 먼저 python -m backend.demo_seed --water")
        levels = level_days(sea)
        templates = {}
        for r in c.execute("select task_id, alert_level from task_templates order by sort_order, task_id").fetchall():
            templates.setdefault(r["alert_level"], []).append(r["task_id"])
        rows = build(c, rnd, farms, sea, levels, templates)
        with c.cursor() as cur:
            for t, sql in INSERT.items():
                if rows[t]:
                    cur.executemany(sql, rows[t])
                print(f"{t}: {len(rows[t])}줄", flush=True)
    print(f"끝: 가상 어가 {len(farms) - 1}곳 + 대표 계정 {MAIN_FARM[0]} (farm_id {MAIN_FARM_ID})")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--water", action="store_true", help="2026 여름 실측 바다 수온 받기")
    ap.add_argument("--clear", action="store_true", help="가상 기록만 지우기")
    a = ap.parse_args()
    if a.water:
        backfill_water()
    elif a.clear:
        with connect() as c:
            print("지운 어가 기록:", len(clear(c)), "곳")
    else:
        seed()
