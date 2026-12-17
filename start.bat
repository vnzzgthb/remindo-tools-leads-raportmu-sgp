@echo off
cd /d "%~dp0"
if not exist "node_modules" (
  echo [INFO] Menginstall dependencies pertama kali...
  call npm install --omit=dev
)
node server.cjs
pause
