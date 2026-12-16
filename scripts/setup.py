"""
초기 세팅 — 저장소 루트에서:
    python scripts/setup.py          팀원 합류: 가상환경 → 패키지 → .env → 공유 DB 접속 확인
    python scripts/setup.py --lead   GitHub·서버 담당: 위 + 표 만들기 (GitHub·VS Code 연동은 편집툴 '초기 세팅' 체크리스트에서)
DB 주소는 화면에 보이지 않게 입력받아 .env에만 쓴다 (git에 안 올라감).
"""
import getpass
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VENV = os.path.join(ROOT, "venv")
PY = os.path.join(VENV, "Scripts", "python.exe") if os.name == "nt" else os.path.join(VENV, "bin", "python")


def step(msg):
    print(f"\n▶ {msg}", flush=True)


def run(args, **kw):
    print("  $", " ".join(args), flush=True)
    return subprocess.run(args, cwd=ROOT, **kw)


def env_get(name):
    p = os.path.join(ROOT, ".env")
    if not os.path.exists(p):
        return ""
    for line in open(p, encoding="utf-8"):
        if line.startswith(name + "="):
            return line.split("=", 1)[1].strip()
    return ""


def env_set(name, value):
    p = os.path.join(ROOT, ".env")
    lines = open(p, encoding="utf-8").read().splitlines() if os.path.exists(p) else []
    for i, line in enumerate(lines):
        if line.startswith(name + "="):
            lines[i] = f"{name}={value}"
            break
    else:
        lines.append(f"{name}={value}")
    with open(p, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")


def main():
    lead = "--lead" in sys.argv
    if sys.version_info < (3, 10):
        sys.exit("Python 3.10 이상이 필요해요")
    step("가상환경 (venv)")
    if not os.path.exists(PY):
        run([sys.executable, "-m", "venv", "venv"], check=True)
    step("패키지 설치")
    run([PY, "-m", "pip", "install", "-q", "-r", "requirements.txt"], check=True)
    step(".env")
    if not os.path.exists(os.path.join(ROOT, ".env")):
        with open(os.path.join(ROOT, ".env.example"), encoding="utf-8") as f:
            open(os.path.join(ROOT, ".env"), "w", encoding="utf-8").write(f.read())
        print("  .env를 만들었어요")
    url = env_get("DATABASE_URL")
    if not url or any(x in url for x in ("계정", "비밀번호", "DB이름")):
        print("  공유 DB 주소를 붙여 넣어 주세요 (GitHub·서버 담당에게 받은 것. 화면에 안 보여요). 비워 두면 '혼자 모드'")
        url = getpass.getpass("  DATABASE_URL: ").strip()
        if url:
            env_set("DATABASE_URL", url)
    if url:
        step("공유 DB 접속 확인")
        ok = run([PY, "-c", "import os,psycopg;from dotenv import load_dotenv;load_dotenv();"
                            "psycopg.connect(os.environ['DATABASE_URL'],connect_timeout=8,prepare_threshold=None).close();print('  접속됨')"])
        if ok.returncode != 0:
            print("  접속 실패: 주소·비밀번호·와이파이(IPv4면 Session pooler 주소)를 확인해 주세요")
        elif lead:
            step("표 만들기")
            run([PY, "-m", "backend.db_init"])
    step("끝")
    print("  start.bat(macOS: bash start.sh)로 켜고 http://localhost:8100/console/ 을 여세요.")
    print("  GitHub·서버 담당은 편집툴 홈 '초기 세팅' 체크리스트에서 GitHub·VS Code 연동을 이어서 해요.")


if __name__ == "__main__":
    main()
