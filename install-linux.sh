#!/usr/bin/env bash
set -euo pipefail

REPO_URL="https://github.com/vnzzgthb/remindo-tools-leads-raportmu-sgp.git"
DEFAULT_DIR="${REMINDO_DIR:-$HOME/remindo-tools}"
SERVICE_NAME="remindo-tools"
CF_SERVICE_NAME="remindo-cloudflared"
APP_USER_RUN="${SUDO_USER:-$(whoami)}"

echo "=================================================="
echo "  Remindo Tools — Linux 1-Command Installer"
echo "=================================================="

# Helper sudo
SUDO=""
if [ "$(id -u)" -ne 0 ] && command -v sudo >/dev/null 2>&1; then
  SUDO="sudo"
fi

# 1. Pastikan curl & git terinstall
if ! command -v curl >/dev/null 2>&1 || ! command -v git >/dev/null 2>&1; then
  echo "[INFO] Menginstall curl & git..."
  if command -v apt-get >/dev/null 2>&1; then
    $SUDO apt-get update -y
    $SUDO apt-get install -y curl git ca-certificates
  elif command -v dnf >/dev/null 2>&1; then
    $SUDO dnf install -y curl git ca-certificates
  elif command -v yum >/dev/null 2>&1; then
    $SUDO yum install -y curl git ca-certificates
  elif command -v pacman >/dev/null 2>&1; then
    $SUDO pacman -Sy --noconfirm curl git ca-certificates
  else
    echo "[ERROR] Package manager tidak dikenali. Install git & curl secara manual."
    exit 1
  fi
fi

# 2. Pastikan Node.js 18+ terinstall (otomatis install Node.js 20 LTS jika belum ada / versi lama)
NODE_MAJOR=0
if command -v node >/dev/null 2>&1; then
  NODE_MAJOR="$(node -v | sed 's/^v//' | cut -d. -f1)"
fi
if [ "$NODE_MAJOR" -lt 18 ]; then
  echo "[INFO] Menginstall Node.js 20 LTS..."
  if command -v apt-get >/dev/null 2>&1; then
    curl -fsSL https://deb.nodesource.com/setup_20.x | $SUDO -E bash -
    $SUDO apt-get install -y nodejs
  elif command -v dnf >/dev/null 2>&1; then
    curl -fsSL https://rpm.nodesource.com/setup_20.x | $SUDO -E bash -
    $SUDO dnf install -y nodejs
  elif command -v pacman >/dev/null 2>&1; then
    $SUDO pacman -Sy --noconfirm nodejs npm
  else
    echo "[ERROR] Gagal install Node.js otomatis. Install Node.js 20 LTS secara manual."
    exit 1
  fi
fi

NODE_BIN="$(command -v node)"
echo "[OK] Node.js $(node -v) & npm $(npm -v) siap."

# 3. Tentukan direktori aplikasi (lokal jika dijalankan dari dalam repo, atau clone otomatis)
SCRIPT_DIR=""
if [ -n "${BASH_SOURCE[0]:-}" ] && [ -f "${BASH_SOURCE[0]}" ]; then
  SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
fi

if [ -n "$SCRIPT_DIR" ] && [ -f "$SCRIPT_DIR/server.cjs" ]; then
  APP_DIR="$SCRIPT_DIR"
elif [ -f "./server.cjs" ]; then
  APP_DIR="$(pwd)"
else
  APP_DIR="$DEFAULT_DIR"
  if [ -d "$APP_DIR/.git" ]; then
    echo "[INFO] Memperbarui repo di ${APP_DIR}..."
    git -C "$APP_DIR" pull --ff-only
  else
    echo "[INFO] Meng-clone Remindo Tools ke ${APP_DIR}..."
    git clone "$REPO_URL" "$APP_DIR"
  fi
fi

cd "$APP_DIR"
chmod +x start.sh install-linux.sh uninstall-linux.sh 2>/dev/null || true

# 4. Siapkan .env & Database contoh
if [ ! -f ".env" ] && [ -f ".env.example" ]; then
  cp .env.example .env
  echo "[INFO] File .env dibuat dari .env.example (edit APP_USER & APP_PASS sesuai kebutuhan)."
fi

mkdir -p Database auth_info_baileys
if [ ! -f "Database/Database.xlsx" ] && [ -f "Database/Database.example.xlsx" ]; then
  cp Database/Database.example.xlsx Database/Database.xlsx
  echo "[INFO] Database contoh disalin ke Database/Database.xlsx."
fi

# 5. Install dependencies npm
echo "[INFO] Menginstall dependencies npm..."
npm install --omit=dev

# Muat .env untuk cek PORT & CLOUDFLARE_TUNNEL_TOKEN
if [ -f ".env" ]; then
  set -a
  # shellcheck disable=SC1091
  . ./.env
  set +a
fi

# 6. Daftarkan systemd agar otomatis jalan saat booting
if command -v systemctl >/dev/null 2>&1 && [ -d /run/systemd/system ]; then
  echo "[INFO] Mendaftarkan service systemd (${SERVICE_NAME})..."
  $SUDO tee "/etc/systemd/system/${SERVICE_NAME}.service" >/dev/null <<EOF
[Unit]
Description=Remindo Tools — WhatsApp Collection Workspace
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=${APP_USER_RUN}
WorkingDirectory=${APP_DIR}
ExecStart=${NODE_BIN} ${APP_DIR}/server.cjs
Restart=always
RestartSec=5
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
EOF

  $SUDO systemctl daemon-reload
  $SUDO systemctl enable "${SERVICE_NAME}"
  $SUDO systemctl restart "${SERVICE_NAME}"

  CF_BIN="$(command -v cloudflared || true)"
  if [ -n "${CLOUDFLARE_TUNNEL_TOKEN:-}" ]; then
    if [ -n "$CF_BIN" ]; then
      echo "[INFO] CLOUDFLARE_TUNNEL_TOKEN terdeteksi — mengaktifkan ${CF_SERVICE_NAME}..."
      $SUDO tee "/etc/systemd/system/${CF_SERVICE_NAME}.service" >/dev/null <<EOF
[Unit]
Description=Remindo Tools — Cloudflare Tunnel
After=network-online.target ${SERVICE_NAME}.service
Wants=network-online.target

[Service]
Type=simple
User=${APP_USER_RUN}
WorkingDirectory=${APP_DIR}
EnvironmentFile=${APP_DIR}/.env
ExecStart=${CF_BIN} tunnel --no-autoupdate run --token \${CLOUDFLARE_TUNNEL_TOKEN}
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF
      $SUDO systemctl daemon-reload
      $SUDO systemctl enable "${CF_SERVICE_NAME}"
      $SUDO systemctl restart "${CF_SERVICE_NAME}"
      echo "[OK] Cloudflare Tunnel (${CF_SERVICE_NAME}) aktif otomatis saat booting!"
    else
      echo "[WARN] CLOUDFLARE_TUNNEL_TOKEN ada di .env, tapi cloudflared belum terinstall."
    fi
  fi
else
  echo "[WARN] systemd tidak aktif di sistem ini. Jalankan manual dengan: cd ${APP_DIR} && ./start.sh"
fi

LOCAL_IP="$(hostname -I 2>/dev/null | awk '{print $1}')"
APP_PORT="${PORT:-3000}"

echo ""
echo "=================================================="
echo "  [OK] Remindo Tools berhasil terinstall!"
echo "=================================================="
echo "  Folder     : ${APP_DIR}"
echo "  Akses Web  : http://${LOCAL_IP:-localhost}:${APP_PORT}"
echo "  Login Awal : admin / remindo123 (ubah di ${APP_DIR}/.env)"
echo "  Cek Status : sudo systemctl status ${SERVICE_NAME}"
echo "  Lihat Log  : sudo journalctl -u ${SERVICE_NAME} -f"
echo "  Uninstall  : bash ${APP_DIR}/uninstall-linux.sh"
echo "=================================================="
