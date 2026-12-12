@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

set "STARTUP_DIR=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
set "SHORTCUT=%STARTUP_DIR%\RemindoTools.lnk"
set "VBS_FILE=%~dp0start-silent.vbs"

set "CF_TOKEN="
if exist ".env" (
  for /f "usebackq tokens=1,* delims==" %%A in (".env") do (
    if /i "%%A"=="CLOUDFLARE_TUNNEL_TOKEN" set "CF_TOKEN=%%B"
  )
)

set "TARGET_BAT=start.bat"
if not "!CF_TOKEN!"=="" set "TARGET_BAT=start-cloudflare.bat"

echo ==================================================
echo   Remindo Tools — Pengaturan Mode Startup Windows
echo ==================================================
if not "!CF_TOKEN!"=="" (
  echo   [INFO] CLOUDFLARE_TUNNEL_TOKEN terdeteksi di .env!
  echo          Mode Otomatis akan menjalankan Remindo + Cloudflare Tunnel sekaligus.
) else (
  echo   [INFO] Mode lokal (jika ingin ikut auto-start Cloudflare, isi CLOUDFLARE_TUNNEL_TOKEN di .env lalu jalankan ulang file ini).
)
echo.
echo   [1] Otomatis saat Windows Booting (Silent / Tanpa Jendela CMD)
echo   [2] Otomatis saat Windows Booting (Tampil Jendela CMD)
echo   [3] Manual saja (Matikan Auto-Run saat Booting)
echo   [0] Keluar
echo.
set /p "CHOICE=Pilih opsi (0-3): "

if "%CHOICE%"=="1" goto AUTO_SILENT
if "%CHOICE%"=="2" goto AUTO_CMD
if "%CHOICE%"=="3" goto MANUAL
goto END

:AUTO_SILENT
> "%VBS_FILE%" (
  echo Set WshShell = CreateObject^("WScript.Shell"^)
  echo WshShell.CurrentDirectory = "%~dp0"
  echo WshShell.Run "cmd /c %TARGET_BAT%", 0, False
)
powershell -NoProfile -Command "$ws=New-Object -ComObject WScript.Shell; $sc=$ws.CreateShortcut('%SHORTCUT%'); $sc.TargetPath='%VBS_FILE%'; $sc.WorkingDirectory='%~dp0'; $sc.Save()"
echo.
echo [OK] Mode OTOMATIS (Silent) aktif menggunakan %TARGET_BAT%!
pause
goto END

:AUTO_CMD
powershell -NoProfile -Command "$ws=New-Object -ComObject WScript.Shell; $sc=$ws.CreateShortcut('%SHORTCUT%'); $sc.TargetPath='%~dp0%TARGET_BAT%'; $sc.WorkingDirectory='%~dp0'; $sc.Save()"
echo.
echo [OK] Mode OTOMATIS (CMD) aktif menggunakan %TARGET_BAT%!
pause
goto END

:MANUAL
if exist "%SHORTCUT%" del /F /Q "%SHORTCUT%"
if exist "%VBS_FILE%" del /F /Q "%VBS_FILE%"
echo.
echo [OK] Mode MANUAL aktif! Auto-run dihapus. Jalankan start.bat atau start-cloudflare.bat saat ingin membuka.
pause
goto END

:END
