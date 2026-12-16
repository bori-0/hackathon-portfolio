#!/usr/bin/env bash
# macOS·Linux: 한 번에 켜기 (Ctrl+C로 모두 끔)
cd "$(dirname "$0")"
[ -d venv ] || python3 -m venv venv
. venv/bin/activate && pip install -q -r requirements.txt
[ -f .env ] || { cp .env.example .env; echo '.env를 만들었어요. DATABASE_URL에 공유 DB 주소를 넣으면 팀원과 실시간으로 공유돼요.'; }
git config user.email >/dev/null 2>&1 || { echo '[!] git 이름·이메일이 없어요. 편집툴에서 기록(커밋)이 안 돼요:'; echo '    git config --global user.name "내 이름"'; echo '    git config --global user.email "GitHub 이메일"'; }
trap 'kill 0' EXIT
uvicorn console.main:app --port 8100 &
uvicorn backend.main:app --reload --port 8010 &
(python -m http.server 5500 --directory frontend) &
sleep 3; echo '열기: http://localhost:8100/'
wait
