@echo off
setlocal
cd /d "%~dp0"
where python >nul 2>nul
if errorlevel 1 (
  echo [!] Python 3.10+ is required. Install from python.org and check "Add python.exe to PATH".
  pause
  exit /b 1
)
rem first run: venv + packages + .env
if not exist venv python -m venv venv
call venv\Scripts\activate.bat
python -m pip install -q -r requirements.txt
if errorlevel 1 (
  echo [!] pip install failed. Check the error above.
  pause
  exit /b 1
)
if not exist .env (
  copy .env.example .env >nul
  echo [i] Created .env - run "python scripts\setup.py" to add the shared DB address.
)
rem git name/email check (needed for commits from the console)
git config user.email >nul 2>nul
if errorlevel 1 (
  echo [!] git user.name / user.email is not set. Commits from the console will fail.
  echo     git config --global user.name "Your Name"
  echo     git config --global user.email "you@users.noreply.github.com"
)
start "console" cmd /k "venv\Scripts\activate.bat && uvicorn console.main:app --port 8100"
start "service" cmd /k "venv\Scripts\activate.bat && uvicorn backend.main:app --reload --port 8010"
start "screen" cmd /k "python -m http.server 5500 --directory frontend"
timeout /t 4 >nul
start "" http://localhost:8100/
