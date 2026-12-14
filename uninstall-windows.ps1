param(
  [switch]$Purge
)

$ErrorActionPreference = 'SilentlyContinue'
$AppDir = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host '==================================================' -ForegroundColor Cyan
Write-Host '  Remindo Tools — Windows Uninstaller' -ForegroundColor Cyan
Write-Host '==================================================' -ForegroundColor Cyan

# 1. Hentikan proses node yang menjalankan server.cjs di folder ini
$procs = Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object {
  $_.CommandLine -match 'server\.cjs'
}
foreach ($p in $procs) {
  Write-Host "[INFO] Menghentikan proses Remindo Tools (PID $($p.ProcessId))..." -ForegroundColor Yellow
  Stop-Process -Id $p.ProcessId -Force
}

# 2. Hapus shortcut auto-start Windows Startup jika ada
$startupLnk = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\Startup\RemindoTools.lnk'
if (Test-Path $startupLnk) {
  Remove-Item $startupLnk -Force
  Write-Host '[INFO] Shortcut auto-start Windows Startup dihapus.' -ForegroundColor Yellow
}

$vbsFile = Join-Path $AppDir 'start-silent.vbs'
if (Test-Path $vbsFile) {
  Remove-Item $vbsFile -Force
  Write-Host '[INFO] start-silent.vbs dihapus.' -ForegroundColor Yellow
}

if ($Purge) {
  Write-Host "[INFO] Menghapus seluruh folder aplikasi: $AppDir" -ForegroundColor Yellow
  Set-Location $HOME
  Remove-Item -Recurse -Force $AppDir
  Write-Host '[OK] Remindo Tools dan seluruh datanya telah dihapus.' -ForegroundColor Green
} else {
  Write-Host '[OK] Proses & auto-start Remindo Tools telah dihentikan dan dihapus.' -ForegroundColor Green
  Write-Host ''
  Write-Host "Folder aplikasi masih dipertahankan agar Database.xlsx aman:"
  Write-Host "  $AppDir"
  Write-Host ''
  Write-Host "Untuk menghapus folder sepenuhnya, jalankan:"
  Write-Host "  Remove-Item -Recurse -Force `"$AppDir`""
}
