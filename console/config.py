"""
편집툴 공통 설정.

- ROOT: 저장소 루트 (console/ 폴더의 부모)
- .env: 루트의 .env를 읽는다. 값은 화면·이력·터미널에 그대로 쓰지 않는다.
- project.json: 기획안에서 만든 프로젝트 스펙. 파일이 바뀌면 다음 요청에서 다시 읽는다.
"""
from __future__ import annotations

import json
import os
import secrets
import socket
import threading

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), os.pardir))
ENV_PATH = os.path.join(ROOT, ".env")
SPEC_PATH = os.path.join(ROOT, "project.json")
CONSOLE_PORT = int(os.environ.get("CONSOLE_PORT", "8100"))

_lock = threading.Lock()
_spec_cache: dict = {"mtime": None, "data": None}


def read_env() -> dict[str, str]:
    """루트 .env를 dict로. 따옴표는 벗긴다. 없으면 빈 dict."""
    out: dict[str, str] = {}
    if not os.path.exists(ENV_PATH):
        return out
    with open(ENV_PATH, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            v = v.strip()
            if len(v) >= 2 and v[0] == v[-1] and v[0] in "\"'":
                v = v[1:-1]
            out[k.strip()] = v
    return out


def env(name: str, default: str = "") -> str:
    return os.environ.get(name) or read_env().get(name, default)


def ensure_pin() -> str:
    """팀 서버는 같은 와이파이의 다른 팀도 열 수 있다. PIN이 없으면 만들어 .env에 적는다."""
    pin = env("CONSOLE_PIN")
    if pin:
        return pin
    pin = f"{secrets.randbelow(10**6):06d}"
    with _lock:
        with open(ENV_PATH, "a", encoding="utf-8") as f:
            f.write(f"\n# 편집툴 팀 PIN (자동 생성). 팀원에게만 알려 주기\nCONSOLE_PIN={pin}\n")
    return pin


def load_spec() -> dict:
    """project.json (mtime 캐시)."""
    try:
        mtime = os.path.getmtime(SPEC_PATH)
    except OSError:
        return {}
    with _lock:
        if _spec_cache["mtime"] != mtime:
            with open(SPEC_PATH, encoding="utf-8") as f:
                _spec_cache["data"] = json.load(f)
            _spec_cache["mtime"] = mtime
        return _spec_cache["data"]


def save_spec(data: dict) -> None:
    with _lock:
        tmp = SPEC_PATH + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
            f.write("\n")
        os.replace(tmp, SPEC_PATH)
        _spec_cache["mtime"] = None


def url(name: str) -> str:
    """서비스 주소. .env(SERVICE_URL 등)가 project.json urls보다 먼저."""
    env_key = {"service": "SERVICE_URL", "frontend": "FRONTEND_URL", "app": "APP_URL", "deploy": "DEPLOY_URL"}.get(name, "")
    return (env(env_key) if env_key else "") or (load_spec().get("urls") or {}).get(name, "")


def lan_ip() -> str:
    """팀원이 접속할 주소를 알려 주기 위한 이 컴퓨터의 내부망 IP (외부로 패킷을 보내지 않는다)."""
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("10.255.255.255", 1))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except OSError:
        return "127.0.0.1"


def safe_path(rel: str) -> str:
    """저장소 안의 경로만 허용 (../ 로 밖을 가리키면 거절)."""
    p = os.path.abspath(os.path.join(ROOT, rel))
    if not (p == ROOT or p.startswith(ROOT + os.sep)):
        raise ValueError("저장소 밖 경로는 쓸 수 없어요")
    return p
