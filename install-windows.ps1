$ErrorActionPreference = 'Stop'

$RepoUrl = 'https://github.com/vnzzgthb/remindo-tools-leads-raportmu-sgp.git'
$DefaultDir = if ($env:REMINDO_DIR) { $env:REMINDO_DIR } else { Join-Path $HOME 'remindo-tools' }

Write-Host '==================================================' -ForegroundColor Cyan
Write-Host '  Remindo Tools — Windows 1-Command Installer' -ForegroundColor Cyan
Write-Host '==================================================' -ForegroundColor Cyan

function Refresh-Path {
  $machine = [Environment]::GetEnvironmentVariable('Path', 'Machine')
  $user = [Environment]::GetEnvironmentVariable('Path', 'User')
  $env:Path = "$machine;$user"
}

function Ensure-Tool($cmd, $wingetId, $label) {
  if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
    Write-Host "[INFO] $label belum terinstall. Menginstall via winget..." -ForegroundColor Yellow
    if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
      throw "winget tidak tersedia. Silakan install $label secara manual lalu jalankan ulang script ini."
    }
    winget install --id $wingetId -e --accept-package-agreements --accept-source-agreements
    Refresh-Path
    if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
      throw "$label selesai diinstall tapi belum terdeteksi di PATH. Tutup & buka ulang PowerShell lalu jalankan ulang perintah ini."
    }
  }
}

Ensure-Tool 'git' 'Git.Git' 'Git'
Ensure-Tool 'node' 'OpenJS.NodeJS.LTS' 'Node.js LTS'

Write-Host "[OK] Node.js $(node -v) & npm $(npm -v) siap." -ForegroundColor Green

# Tentukan folder target
if (Test-Path (Join-Path (Get-Location) 'server.cjs')) {
  $AppDir = (Get-Location).Path
} else {
  $AppDir = $DefaultDir
  if (Test-Path (Join-Path $AppDir '.git')) {
    Write-Host "[INFO] Memperbarui repo di $AppDir..." -ForegroundColor Cyan
    git -C $AppDir pull --ff-only
  } else {
    Write-Host "[INFO] Meng-clone Remindo Tools ke $AppDir..." -ForegroundColor Cyan
    git clone $RepoUrl $AppDir
  }
}

Set-Location $AppDir

if (-not (Test-Path '.env') -and (Test-Path '.env.example')) {
  Copy-Item '.env.example' '.env'
  Write-Host '[INFO] File .env dibuat dari .env.example (edit APP_USER & APP_PASS sesuai kebutuhan).' -ForegroundColor Yellow
}

New-Item -ItemType Directory -Force -Path 'Database', 'auth_info_baileys' | Out-Null
if (-not (Test-Path 'Database\Database.xlsx') -and (Test-Path 'Database\Database.example.xlsx')) {
  Copy-Item 'Database\Database.example.xlsx' 'Database\Database.xlsx'
  Write-Host '[INFO] Database contoh disalin ke Database\Database.xlsx.' -ForegroundColor Yellow
}

Write-Host '[INFO] Menginstall dependencies npm...' -ForegroundColor Cyan
npm install --omit=dev

Write-Host ''
Write-Host '==================================================' -ForegroundColor Green
Write-Host '  [OK] Remindo Tools berhasil terinstall!' -ForegroundColor Green
Write-Host '==================================================' -ForegroundColor Green
Write-Host "  Folder     : $AppDir"
Write-Host "  Jalankan   : cd `"$AppDir`"; .\start.bat"
Write-Host '  Akses Web  : http://localhost:3000'
Write-Host '  Login Awal : admin / remindo123 (ubah di .env)'
Write-Host "  Uninstall  : powershell -ExecutionPolicy Bypass -File `"$AppDir\uninstall-windows.ps1`""
Write-Host '==================================================' -ForegroundColor Green
