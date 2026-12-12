#!/usr/bin/env bash
set -e

cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] Node.js belum terinstall. Install Node.js 18+ terlebih dahulu."
  exit 1
fi

if [ ! -f ".env" ] && [ -f ".env.example" ]; then
  echo "[INFO] Membuat .env dari .env.example..."
  cp .env.example .env
fi

if [ ! -f "Database/Database.xlsx" ] && [ -f "Database/Database.example.xlsx" ]; then
  echo "[INFO] Menyalin Database.example.xlsx ke Database/Database.xlsx..."
  cp Database/Database.example.xlsx Database/Database.xlsx
fi

if [ ! -d "node_modules" ]; then
  echo "[INFO] Menginstall dependencies..."
  npm install
fi

# Load .env variables safely
if [ -f ".env" ]; then
  set -a
  # shellcheck disable=SC1091
  . ./.env
  set +a
fi

PORT="${PORT:-3000}"

if ! command -v cloudflared >/dev/null 2>&1; then
  echo "[ERROR] cloudflared belum terinstall."
  echo "Install di Ubuntu/Debian:"
  echo "  curl -fsSL https://pkg.cloudflare.com/cloudflare-main.gpg | sudo tee /usr/share/keyrings/cloudflare-main.gpg >/dev/null"
  echo "  echo 'deb [signed-by=/usr/share/keyrings/cloudflare-main.gpg] https://pkg.cloudflare.com/cloudflared any main' | sudo tee /etc/apt/sources.list.d/cloudflared.list"
  echo "  sudo apt update && sudo apt install -y cloudflared"
  echo "Install di macOS: brew install cloudflared"
  exit 1
fi

echo "[INFO] Menjalankan server Remindo Tools di port ${PORT}..."
node server.cjs &
SERVER_PID=$!

cleanup() {
  echo ""
  echo "[INFO] Menghentikan server Remindo Tools (PID ${SERVER_PID})..."
  kill "$SERVER_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

sleep 2

if [ -n "${CLOUDFLARE_TUNNEL_TOKEN:-}" ]; then
  echo "[INFO] Menghubungkan Cloudflare Tunnel permanen (Token dari .env)..."
  cloudflared tunnel --no-autoupdate run --token "$CLOUDFLARE_TUNNEL_TOKEN"
else
  echo "[INFO] CLOUDFLARE_TUNNEL_TOKEN kosong di .env — menjalankan Quick Tunnel gratis..."
  cloudflared tunnel --url "http://localhost:${PORT}"
fi
