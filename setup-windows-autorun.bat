@echo off
setlocal
cd /d "%~dp0"

set "STARTUP_DIR=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
set "SHORTCUT=%STARTUP_DIR%\RemindoTools.lnk"
set "VBS_FILE=%~dp0start-silent.vbs"

echo ==================================================
echo   Remindo Tools — Pengaturan Mode Startup Windows
echo ==================================================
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
  echo WshShell.Run "cmd /c start.bat", 0, False
)
powershell -NoProfile -Command "$ws=New-Object -ComObject WScript.Shell; $sc=$ws.CreateShortcut('%SHORTCUT%'); $sc.TargetPath='%VBS_FILE%'; $sc.WorkingDirectory='%~dp0'; $sc.Save()"
echo.
echo [OK] Mode OTOMATIS (Silent) aktif! Remindo Tools akan jalan otomatis saat Windows menyala.
pause
goto END

:AUTO_CMD
powershell -NoProfile -Command "$ws=New-Object -ComObject WScript.Shell; $sc=$ws.CreateShortcut('%SHORTCUT%'); $sc.TargetPath='%~dp0start.bat'; $sc.WorkingDirectory='%~dp0'; $sc.Save()"
echo.
echo [OK] Mode OTOMATIS (CMD) aktif! Remindo Tools akan jalan otomatis saat Windows menyala.
pause
goto END

:MANUAL
if exist "%SHORTCUT%" del /F /Q "%SHORTCUT%"
if exist "%VBS_FILE%" del /F /Q "%VBS_FILE%"
echo.
echo [OK] Mode MANUAL aktif! Auto-run dihapus. Jalankan start.bat atau run.bat saat ingin membuka.
pause
goto END

:END
