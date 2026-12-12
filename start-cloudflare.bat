@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo ==================================================
echo   Remindo Tools + Cloudflare Tunnel Launcher
echo ==================================================

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js belum terinstall. Download di https://nodejs.org/
  pause
  exit /b 1
)

if not exist ".env" if exist ".env.example" (
  echo [INFO] Membuat file .env dari .env.example...
  copy /Y ".env.example" ".env" >nul
)

if not exist "Database\Database.xlsx" if exist "Database\Database.example.xlsx" (
  echo [INFO] Menyalin Database.example.xlsx ke Database\Database.xlsx...
  copy /Y "Database\Database.example.xlsx" "Database\Database.xlsx" >nul
)

if not exist "node_modules" (
  echo [INFO] Menginstall dependencies npm...
  call npm install
)

set "PORT=3000"
set "CLOUDFLARE_TUNNEL_TOKEN="
if exist ".env" (
  for /f "usebackq tokens=1,* delims==" %%A in (".env") do (
    set "KEY=%%A"
    set "VAL=%%B"
    if /i "!KEY!"=="PORT" set "PORT=!VAL!"
    if /i "!KEY!"=="CLOUDFLARE_TUNNEL_TOKEN" set "CLOUDFLARE_TUNNEL_TOKEN=!VAL!"
  )
)

where cloudflared >nul 2>&1
if errorlevel 1 (
  echo [WARN] cloudflared belum terinstall.
  echo Jalankan perintah berikut di PowerShell, lalu buka ulang file ini:
  echo   winget install --id Cloudflare.cloudflared
  pause
  exit /b 1
)

echo [INFO] Menjalankan server Remindo Tools di port !PORT!...
start "Remindo Tools Server" /min cmd /c "node server.cjs"
timeout /t 3 /nobreak >nul

if not "!CLOUDFLARE_TUNNEL_TOKEN!"=="" (
  echo [INFO] Menghubungkan Cloudflare Tunnel permanen (Token dari .env)...
  cloudflared tunnel --no-autoupdate run --token "!CLOUDFLARE_TUNNEL_TOKEN!"
) else (
  echo [INFO] CLOUDFLARE_TUNNEL_TOKEN kosong di .env.
  echo [INFO] Menjalankan Cloudflare Quick Tunnel (link sementara gratis)...
  cloudflared tunnel --url http://localhost:!PORT!
)

pause
