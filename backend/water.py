"""관측소 수온 받기·쌓기와 특보 단계 판정 (F-01). 판정은 코드가 한다 (AI 아님).

출처: 국립해양조사원 조위관측소 최신 관측데이터 (공공데이터포털, 공공저작물 출처표시 1유형)
키: .env의 OBSERVATION_API_KEY (코드·로그에 값을 남기지 않는다)

- 1시간마다 제주 관측소 5곳의 지난 며칠치 1시간 간격 수온을 받아 water_obs에 쌓는다
- 날짜별 하루 최고 수온으로 단계를 판정해 water_status에 날짜별 한 줄로 남긴다
- 받아 오지 못하면 마지막으로 쌓인 값을 그대로 쓴다 (N-02)

손으로 돌리기:  python -m backend.water --days 7
"""
import datetime as dt
import json
import os
import threading
import time
import urllib.parse
import urllib.request

from .db import connect

API_URL = "https://apis.data.go.kr/1192136/dtRecent/GetDTRecentApiService"
SOURCE = "국립해양조사원 {name} 조위관측소"
KST = dt.timezone(dt.timedelta(hours=9))

# 제주 조위관측소 (2026-12-18 API로 확인)
STATIONS = {
    "DT_0004": "제주",
    "DT_0010": "서귀포",
    "DT_0022": "성산포",
    "DT_0023": "모슬포",
    "DT_0021": "추자도",
}
# 어가 주소(읍·면) → 관할 관측소. 2026-12-19 기획 확정 (관측소 5곳)
# 위에서부터 맞춰 봄: 주소에 '제주특별자치도'·'서귀포시'가 같이 들어가도 읍·면 이름이 먼저 걸리게 순서를 지킨다
# 특보 해역(단계)은 아직 미정 — 기획의 특보 구역표 대조 뒤 칸을 더할 예정
REGION_STATION = [
    (("한림", "한경", "대정", "안덕", "모슬포"), "DT_0023"),
    (("성산", "구좌", "표선", "우도"), "DT_0022"),
    (("서귀포", "남원", "중문"), "DT_0010"),
    (("추자",), "DT_0021"),
    (("애월", "조천", "제주"), "DT_0004"),
]
DEFAULT_STATION = "DT_0004"
# 관측소 위치 (위도, 경도) — API 응답 lat·lot, 2026-12-18 확인
STATION_POS = {
    "DT_0004": (33.5275, 126.54305),
    "DT_0010": (33.24, 126.56166),
    "DT_0022": (33.47472, 126.92777),
    "DT_0023": (33.21444, 126.25111),
    "DT_0021": (33.96194, 126.30027),
}

# 특보 기준 (CLAUDE.md 0장): 예비특보 25℃, 주의보 28℃, 경보 28℃ 3일 이상
PRE_ALERT, WATCH = 25.0, 28.0
WARNING_DAYS = 3
# 해제: 주의보는 기준(28℃)보다 낮은 수온이 5일 이상 이어지면 해제 (기획서 5-2, 2026 고수온·적조 종합대책 참고4)
# 그 전에는 하루 수온이 내려가도 주의보로 둔다. 경보의 해제 기준은 자료에 없어 3일 연속이 끊기면 주의보로 본다
RELEASE_DAYS = 5
LEVEL_NONE = "없음"

COLLECT_EVERY_SEC = int(os.environ.get("WATER_COLLECT_MIN", "60")) * 60
BACKFILL_DAYS = 4  # 경보(3일 연속) 판정에 필요한 날 + 하루 여유
# 센서 오류값 거르기: 2026 여름 성산포에 0.0℃·607.1℃ 같은 값이 섞여 옴 → 판정·화면 값에서 뺌 (water_obs에는 받은 그대로 둠)
VALID_SQL = "water_temp between 2 and 35"

_lock = threading.Lock()
_last_collect = 0.0
_last_error = ""


# ---------- 판정 (순수 함수) ----------

def day_level(temp: float | None, streak_ge_watch: int) -> str:
    """하루 최고 수온과 '28℃ 이상 연속 날 수(오늘 포함)'로 단계 판정."""
    if temp is None:
        return LEVEL_NONE
    if temp >= WATCH and streak_ge_watch >= WARNING_DAYS:
        return "경보"
    if temp >= WATCH:
        return "주의보"
    if temp >= PRE_ALERT:
        return "예비특보"
    return LEVEL_NONE


def judge_days(daily: list[tuple[dt.date, float]]) -> list[tuple[dt.date, float, str]]:
    """날짜순 (날짜, 하루 최고 수온) → (날짜, 수온, 단계). 날짜가 비면 연속이 끊긴 것으로 본다.
    주의보·경보가 한 번 나면 28℃ 아래가 RELEASE_DAYS일 이어질 때까지 '주의보'로 둔다 (해제 기준)."""
    out, streak, prev = [], 0, None
    watch_on, below = False, 0  # 주의보·경보가 이어지는 중인지, 그 뒤 28℃ 아래가 며칠째인지
    for d, t in sorted(daily):
        contiguous = prev is not None and (d - prev).days == 1
        if not contiguous:
            watch_on, below = False, 0
        streak = (streak + 1 if contiguous else 1) if t >= WATCH else 0
        level = day_level(t, streak)
        if t >= WATCH:
            watch_on, below = True, 0
        elif watch_on:
            below += 1
            if below < RELEASE_DAYS:
                level = "주의보"
            else:
                watch_on = False
        out.append((d, t, level))
        prev = d
    return out


def level_since(judged: list[tuple[dt.date, float, str]]) -> dt.date | None:
    """마지막 날 단계가 시작된 날 (같은 단계가 이어진 첫날)."""
    if not judged or judged[-1][2] == LEVEL_NONE:
        return None
    level, since, prev = judged[-1][2], judged[-1][0], judged[-1][0]
    for d, _, lv in reversed(judged[:-1]):
        if lv != level or (prev - d).days != 1:
            break
        since, prev = d, d
    return since


def station_for(region: str | None) -> str:
    for words, code in REGION_STATION:
        if region and any(w in region for w in words):
            return code
    return DEFAULT_STATION


# ---------- 받기 ----------

def fetch_day(code: str, day: dt.date) -> list[dict]:
    key = os.environ.get("OBSERVATION_API_KEY", "").strip()
    if not key:
        raise RuntimeError(".env에 OBSERVATION_API_KEY가 없어요")
    q = urllib.parse.urlencode({"serviceKey": key, "obsCode": code, "reqDate": day.strftime("%Y%m%d"),
                                "min": "60", "numOfRows": "300", "pageNo": "1", "type": "json"})
    try:
        with urllib.request.urlopen(f"{API_URL}?{q}", timeout=20) as r:
            body = json.loads(r.read().decode("utf-8"))
    except Exception as e:  # 주소에 키가 들어 있어서 예외 글을 그대로 남기지 않는다
        raise RuntimeError(f"관측소 API 호출 실패 ({code}, {type(e).__name__})") from None
    head = body.get("header") or {}
    if head.get("resultCode") != "00":
        raise RuntimeError(f"관측소 API 오류 ({code}): {head.get('resultMsg')}")
    items = ((body.get("body") or {}).get("items") or {}).get("item") or []
    rows = []
    for it in items:
        if it.get("wtem") is None:
            continue
        at = dt.datetime.strptime(it["obsrvnDt"], "%Y-%m-%d %H:%M").replace(tzinfo=KST)
        rows.append({"code": code, "name": STATIONS.get(code, it.get("obsvtrNm") or code), "at": at,
                     "temp": float(it["wtem"]), "sal": it.get("slntQty")})
    return rows


def collect(days: int = BACKFILL_DAYS, codes=None) -> dict:
    """관측소별로 오늘 포함 days일치를 받아 water_obs에 쌓고 water_status를 다시 계산한다."""
    global _last_collect, _last_error
    codes = list(codes or STATIONS)
    today = dt.datetime.now(KST).date()
    got, errors = 0, []
    with _lock:
        with connect() as c:
            for code in codes:
                rows = []
                for i in range(days):
                    try:
                        rows += fetch_day(code, today - dt.timedelta(days=i))
                    except RuntimeError as e:
                        errors.append(str(e))
                if rows:
                    with c.cursor() as cur:
                        cur.executemany(
                            "insert into water_obs (station_code, station_name, observed_at, water_temp, salinity) "
                            "values (%(code)s, %(name)s, %(at)s, %(temp)s, %(sal)s) "
                            "on conflict (station_code, observed_at) do update set water_temp = excluded.water_temp, "
                            "salinity = excluded.salinity, fetched_at = now()", rows)
                    got += len(rows)
                _refresh_status(c, code)
        _last_collect = time.time()
        _last_error = "; ".join(errors[:3])
    return {"rows": got, "errors": errors}


def _daily(c, code: str, days: int = 30) -> list[tuple[dt.date, float]]:
    rows = c.execute(
        "select (observed_at at time zone 'Asia/Seoul')::date d, max(water_temp) t from water_obs "
        "where station_code = %s and observed_at > now() - make_interval(days => %s) and " + VALID_SQL + " "
        "group by 1 order by 1", (code, days)).fetchall()
    return [(r["d"], float(r["t"])) for r in rows]


def _refresh_status(c, code: str):
    """water_status에 관측소(region=관측소 이름)·날짜별 한 줄 (있으면 고쳐 쓰기)."""
    name = STATIONS.get(code, code)
    judged = judge_days(_daily(c, code))
    src = SOURCE.format(name=name) + " · 하루 최고 수온"
    with c.cursor() as cur:
        cur.executemany(
            "insert into water_status (region, measured_date, water_temp, alert_level, source) values (%s, %s, %s, %s, %s) "
            "on conflict (region, measured_date) do update set water_temp = excluded.water_temp, "
            "alert_level = excluded.alert_level, source = excluded.source",
            [(name, d, t, lv, src) for d, t, lv in judged])


# ---------- 읽기 ----------

def current(farm_id: str | int | None) -> dict | None:
    """/api/status 응답에 넣을 값. 쌓인 값이 하나도 없으면 None."""
    with connect() as c:
        farm = None
        if farm_id not in (None, ""):
            try:
                farm = c.execute("select region from farms where farm_id = %s", (int(farm_id),)).fetchone()
            except ValueError:
                farm = None
        code = station_for(farm and farm["region"])
        last = c.execute("select observed_at, water_temp from water_obs where station_code = %s and " + VALID_SQL + " "
                         "order by observed_at desc limit 1", (code,)).fetchone()
        if not last:
            return None
        judged = judge_days(_daily(c, code))
    name = STATIONS[code]
    since = level_since(judged)
    return {
        "region": f"{name} 연안",
        "water_temp": float(last["water_temp"]),
        "alert_level": judged[-1][2] if judged else LEVEL_NONE,
        "alert_since": since.isoformat() if since else None,
        "source": SOURCE.format(name=name) + " (바다 수온, 특보 단계는 하루 최고 수온으로 앱이 계산)",
        "checked_at": last["observed_at"].astimezone(KST).isoformat(timespec="minutes"),
    }


def current_on(farm_id: str | int | None, day: dt.date) -> dict | None:
    """그 날짜 기준 /api/status 값 (지난여름 시연 재현용). 그날 값이 없으면 None."""
    with connect() as c:
        farm = None
        if farm_id not in (None, ""):
            try:
                farm = c.execute("select region from farms where farm_id = %s", (int(farm_id),)).fetchone()
            except ValueError:
                farm = None
        code = station_for(farm and farm["region"])
        last = c.execute("select observed_at, water_temp from water_obs where station_code = %s and " + VALID_SQL + " "
                         "and (observed_at at time zone 'Asia/Seoul')::date = %s order by water_temp desc limit 1",
                         (code, day)).fetchone()
        if not last:
            return None
        rows = c.execute(
            "select (observed_at at time zone 'Asia/Seoul')::date d, max(water_temp) t from water_obs "
            "where station_code = %s and " + VALID_SQL + " "
            "and (observed_at at time zone 'Asia/Seoul')::date between %s and %s group by 1 order by 1",
            (code, day - dt.timedelta(days=30), day)).fetchall()
        judged = judge_days([(r["d"], float(r["t"])) for r in rows])
    name = STATIONS[code]
    since = level_since(judged)
    return {
        "region": f"{name} 연안",
        "water_temp": float(last["water_temp"]),
        "alert_level": judged[-1][2] if judged else LEVEL_NONE,
        "alert_since": since.isoformat() if since else None,
        "source": SOURCE.format(name=name) + f" ({day.isoformat()} 하루 최고 바다 수온, 특보 단계는 앱이 계산)",
        "checked_at": last["observed_at"].astimezone(KST).isoformat(timespec="minutes"),
    }


def all_stations() -> list[dict]:
    """관리자용: 관측소 전체의 최근 수온·단계 (관할 어가 수 포함)."""
    out = []
    with connect() as c:
        farms = c.execute("select region from farms where not is_test").fetchall()
        for code, name in STATIONS.items():
            last = c.execute("select observed_at, water_temp from water_obs where station_code = %s and " + VALID_SQL + " "
                             "order by observed_at desc limit 1", (code,)).fetchone()
            judged = judge_days(_daily(c, code))
            since = level_since(judged)
            lat, lon = STATION_POS.get(code, (None, None))
            out.append({
                "station_code": code, "station_name": name,
                "water_temp": float(last["water_temp"]) if last else None,
                "alert_level": judged[-1][2] if judged else "확인 필요",
                "alert_since": since.isoformat() if since else None,
                "checked_at": last["observed_at"].astimezone(KST).isoformat(timespec="minutes") if last else None,
                "lat": lat, "lon": lon,
                "farm_count": sum(1 for f in farms if station_for(f["region"]) == code),
            })
    return out


def history(code: str, days: int = 30) -> list[dict]:
    """관리자용: 관측소 날짜별 하루 최고 수온과 단계."""
    with connect() as c:
        judged = judge_days(_daily(c, code, days))
    return [{"date": d.isoformat(), "water_temp": t, "alert_level": lv} for d, t, lv in judged]


def hourly(code: str, days: int = 7) -> list[dict]:
    """관리자 내보내기용: 관측소 1시간 간격 원자료 (받은 그대로, 판정 없음)."""
    with connect() as c:
        rows = c.execute(
            "select observed_at, water_temp, salinity from water_obs where station_code = %s "
            "and observed_at > now() - make_interval(days => %s) order by observed_at", (code, days)).fetchall()
    return [{"observed_at": r["observed_at"].astimezone(KST).isoformat(timespec="minutes"),
             "water_temp": float(r["water_temp"]) if r["water_temp"] is not None else None,
             "salinity": float(r["salinity"]) if r["salinity"] is not None else None} for r in rows]


def level_on(c, region: str | None, day: dt.date, days: int = 30) -> str:
    """그 날짜의 특보 단계 (할 일 API용). 관할 관측소의 그날까지 하루 최고 수온으로 판정.
    그날·전날 값이 없으면 '확인 필요' (N-01)."""
    code = station_for(region)
    rows = c.execute(
        "select (observed_at at time zone 'Asia/Seoul')::date d, max(water_temp) t from water_obs "
        "where station_code = %s and " + VALID_SQL + " "
        "and (observed_at at time zone 'Asia/Seoul')::date between %s and %s group by 1 order by 1",
        (code, day - dt.timedelta(days=days), day)).fetchall()
    if not rows or rows[-1]["d"] < day - dt.timedelta(days=1):
        return "확인 필요"
    return judge_days([(r["d"], float(r["t"])) for r in rows])[-1][2]


def temp_for(farm_id: int, day: dt.date) -> dict | None:
    """기록 자동 채움용: 그날 어가 근처 관측소의 하루 최고 수온 (수조 수온 아님, 사용자가 고칠 수 있게)."""
    with connect() as c:
        farm = c.execute("select region from farms where farm_id = %s", (farm_id,)).fetchone()
        code = station_for(farm and farm["region"])
        r = c.execute("select max(water_temp) t from water_obs where station_code = %s and " + VALID_SQL + " "
                      "and (observed_at at time zone 'Asia/Seoul')::date = %s", (code, day)).fetchone()
    if not r or r["t"] is None:
        return None
    return {"water_temp": float(r["t"]), "source": SOURCE.format(name=STATIONS[code]) + " · 하루 최고 (바다)"}


def now_iso() -> str:
    return dt.datetime.now(KST).isoformat(timespec="minutes")


def status() -> dict:
    return {"last_collect": _last_collect, "last_error": _last_error}


# ---------- 1시간마다 ----------

_started = False


def start_background():
    """서비스가 켜질 때 한 번 받고, 그다음 1시간마다 받는다. 키가 없으면 아무것도 안 한다."""
    global _started
    if _started or not os.environ.get("OBSERVATION_API_KEY") or not os.environ.get("DATABASE_URL"):
        return
    _started = True

    def loop():
        while True:
            try:
                collect()
            except Exception as e:  # noqa: BLE001 — 수집 실패해도 서비스는 계속 (N-02)
                global _last_error
                _last_error = type(e).__name__
            time.sleep(COLLECT_EVERY_SEC)

    threading.Thread(target=loop, name="water-collect", daemon=True).start()


def collect_if_stale():
    """서버가 잠들어 있다 깨어난 경우(무료 배포) 화면 요청 때 뒤에서 다시 받기. 기다리지 않는다."""
    if _last_collect and time.time() - _last_collect < COLLECT_EVERY_SEC:
        return
    if _lock.locked() or not os.environ.get("OBSERVATION_API_KEY"):
        return
    threading.Thread(target=lambda: _safe(collect), daemon=True).start()


def _safe(fn):
    try:
        fn()
    except Exception:  # noqa: BLE001
        pass


if __name__ == "__main__":
    import argparse

    from dotenv import load_dotenv

    load_dotenv()
    ap = argparse.ArgumentParser()
    ap.add_argument("--days", type=int, default=BACKFILL_DAYS)
    a = ap.parse_args()
    res = collect(days=a.days)
    print(f"받은 줄: {res['rows']}, 오류 {len(res['errors'])}건")
    for e in res["errors"][:5]:
        print(" -", e)
