@echo off
setlocal
cd /d "%~dp0"
if not exist "backend\.env" copy "backend\.env.example" "backend\.env" >nul
if not exist ".venv\Scripts\python.exe" (
  py -3.12 -m venv .venv
  if errorlevel 1 goto failed
)
if not exist ".venv\emotion-installed" (
  ".venv\Scripts\python.exe" -m pip install -r backend\requirements.txt
  if errorlevel 1 goto failed
  echo ready > ".venv\emotion-installed"
)
".venv\Scripts\python.exe" backend\start_web.py
if errorlevel 1 goto failed
exit /b 0
:failed
echo Check START-HERE.md and the error above.
pause
exit /b 1
