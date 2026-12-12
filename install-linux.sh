#!/usr/bin/env bash
set -e

APP_DIR="$(cd "$(dirname "$0")" && pwd)"
APP_USER_RUN="${SUDO_USER:-$(whoami)}"
NODE_BIN="$(command -v node || true)"
CF_BIN="$(command -v cloudflared || true)"
SERVICE_NAME="remindo-tools"
CF_SERVICE_NAME="remindo-cloudflared"

echo "=================================================="
echo "  Remindo Tools — Linux Auto-Start Installer"
echo "=================================================="

if [ -z "$NODE_BIN" ]; then
  echo "[ERROR] Node.js belum terinstall. Install Node.js 18+ terlebih dahulu."
  exit 1
fi

cd "$APP_DIR"

if [ ! -f ".env" ] && [ -f ".env.example" ]; then
  cp .env.example .env
  echo "[INFO] File .env dibuat dari .env.example (silakan edit APP_USER & APP_PASS)."
fi

if [ ! -f "Database/Database.xlsx" ] && [ -f "Database/Database.example.xlsx" ]; then
  cp Database/Database.example.xlsx Database/Database.xlsx
  echo "[INFO] Database/Database.example.xlsx disalin ke Database/Database.xlsx."
fi

if [ ! -d "node_modules" ]; then
  echo "[INFO] Menginstall dependencies npm..."
  npm install --omit=dev
fi

# Load .env to check CLOUDFLARE_TUNNEL_TOKEN
if [ -f ".env" ]; then
  set -a
  # shellcheck disable=SC1091
  . ./.env
  set +a
fi

if ! command -v systemctl >/dev/null 2>&1; then
  echo "[WARN] systemd tidak tersedia di sistem ini. Gunakan ./start.sh atau Docker Compose."
  exit 0
fi

echo "[INFO] Mendaftarkan service systemd (${SERVICE_NAME}) agar otomatis jalan saat booting..."
sudo tee "/etc/systemd/system/${SERVICE_NAME}.service" >/dev/null <<EOF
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

sudo systemctl daemon-reload
sudo systemctl enable "${SERVICE_NAME}"
sudo systemctl restart "${SERVICE_NAME}"

# Auto-enable Cloudflare Tunnel service if token is configured in .env
if [ -n "${CLOUDFLARE_TUNNEL_TOKEN:-}" ]; then
  if [ -n "$CF_BIN" ]; then
    echo "[INFO] CLOUDFLARE_TUNNEL_TOKEN terdeteksi — mendaftarkan auto-start ${CF_SERVICE_NAME}..."
    sudo tee "/etc/systemd/system/${CF_SERVICE_NAME}.service" >/dev/null <<EOF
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
    sudo systemctl daemon-reload
    sudo systemctl enable "${CF_SERVICE_NAME}"
    sudo systemctl restart "${CF_SERVICE_NAME}"
    echo "[OK] Cloudflare Tunnel (${CF_SERVICE_NAME}) juga aktif otomatis saat booting!"
  else
    echo "[WARN] CLOUDFLARE_TUNNEL_TOKEN ada di .env, tapi cloudflared belum terinstall."
    echo "       Install cloudflared lalu jalankan ulang ./install-linux.sh agar tunnel ikut auto-start."
  fi
fi

echo ""
echo "[OK] Remindo Tools aktif dan otomatis berjalan setiap kali Linux booting!"
echo "     Cek status : sudo systemctl status ${SERVICE_NAME}"
echo "     Lihat log  : sudo journalctl -u ${SERVICE_NAME} -f"
echo "     Restart    : sudo systemctl restart ${SERVICE_NAME}"
