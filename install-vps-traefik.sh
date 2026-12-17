#!/usr/bin/env bash
set -euo pipefail

REPO_URL="https://github.com/vnzzgthb/remindo-tools-leads-raportmu-sgp.git"
APP_DIR="${REMINDO_DIR:-$HOME/remindo-tools}"
DOMAIN="${1:-${REMINDO_DOMAIN:-}}"

echo "=================================================="
echo "  Remindo Tools — VPS Installer (Docker + Traefik)"
echo "=================================================="

SUDO=""
if [ "$(id -u)" -ne 0 ] && command -v sudo >/dev/null 2>&1; then
  SUDO="sudo"
fi

# 1. Pastikan git & curl terinstall
if ! command -v git >/dev/null 2>&1 || ! command -v curl >/dev/null 2>&1; then
  echo "[INFO] Menginstall git & curl..."
  if command -v apt-get >/dev/null 2>&1; then
    $SUDO apt-get update -y
    $SUDO apt-get install -y git curl ca-certificates
  elif command -v dnf >/dev/null 2>&1; then
    $SUDO dnf install -y git curl ca-certificates
  elif command -v yum >/dev/null 2>&1; then
    $SUDO yum install -y git curl ca-certificates
  else
    echo "[ERROR] Package manager tidak dikenali. Install git & curl secara manual."
    exit 1
  fi
fi

# 2. Pastikan Docker & Docker Compose terinstall dan aktif
if ! command -v docker >/dev/null 2>&1; then
  echo "[INFO] Menginstall Docker..."
  curl -fsSL https://get.docker.com | $SUDO sh
fi
if command -v systemctl >/dev/null 2>&1; then
  $SUDO systemctl enable --now docker >/dev/null 2>&1 || true
fi

# 3. Tanya domain jika belum diisi lewat argumen / REMINDO_DOMAIN
if [ -z "$DOMAIN" ]; then
  read -rp "Masukkan domain tujuan (contoh: rmd.digitune.my.id): " DOMAIN </dev/tty
fi
DOMAIN="$(echo "$DOMAIN" | sed 's|https\?://||g; s|/.*||g; s/[[:space:]]//g')"
if [ -z "$DOMAIN" ]; then
  echo "[ERROR] Domain wajib diisi. Contoh: bash install-vps-traefik.sh rmd.digitune.my.id"
  exit 1
fi

# 4. Clone atau update repo
if [ -d "$APP_DIR/.git" ]; then
  echo "[INFO] Memperbarui repo di ${APP_DIR}..."
  git -C "$APP_DIR" pull --ff-only
else
  echo "[INFO] Meng-clone Remindo Tools ke ${APP_DIR}..."
  git clone "$REPO_URL" "$APP_DIR"
fi

cd "$APP_DIR"

# 5. Siapkan .env
if [ ! -f ".env" ] && [ -f ".env.example" ]; then
  cp .env.example .env
  echo "[INFO] File .env dibuat dari .env.example (WAJIB ubah APP_PASS sebelum online!)."
fi

# 6. Pastikan network traefik_default & container traefik tersedia
if ! $SUDO docker network inspect traefik_default >/dev/null 2>&1; then
  echo "[INFO] Membuat Docker network traefik_default..."
  $SUDO docker network create traefik_default
fi

if ! $SUDO docker ps --format '{{.Names}}' | grep -qx 'traefik'; then
  echo "[INFO] Traefik belum berjalan — menjalankan Traefik v3 (aman, tanpa dashboard publik)..."
  $SUDO docker rm -f traefik >/dev/null 2>&1 || true
  $SUDO docker run -d --name traefik --restart unless-stopped \
    --network traefik_default \
    -p 80:80 -p 443:443 \
    -v /var/run/docker.sock:/var/run/docker.sock:ro \
    traefik:v3 \
    --providers.docker=true \
    --providers.docker.exposedbydefault=false \
    --entrypoints.web.address=:80 \
    --entrypoints.websecure.address=:443
else
  echo "[OK] Menggunakan container Traefik bawaan VPS."
  $SUDO docker network connect traefik_default traefik >/dev/null 2>&1 || true
fi

# 7. Buat docker-compose.override.yml untuk Traefik routing
cat <<EOF > "$APP_DIR/docker-compose.override.yml"
services:
  remindo-tools:
    networks:
      - default
      - traefik_default
    labels:
      - "traefik.enable=true"
      - "traefik.docker.network=traefik_default"
      - "traefik.http.routers.remindo.rule=Host(\`${DOMAIN}\`)"
      - "traefik.http.routers.remindo.entrypoints=web"
      - "traefik.http.routers.remindo-tls.rule=Host(\`${DOMAIN}\`)"
      - "traefik.http.routers.remindo-tls.entrypoints=websecure"
      - "traefik.http.routers.remindo-tls.tls=true"
      - "traefik.http.services.remindo.loadbalancer.server.port=3000"

networks:
  traefik_default:
    external: true
EOF

# 8. Build & jalankan container
echo "[INFO] Membangun & menjalankan Remindo Tools..."
$SUDO docker compose up -d --build --force-recreate

echo ""
echo "=================================================="
echo "  [OK] Remindo Tools aktif di VPS (Docker + Traefik)!"
echo "=================================================="
echo "  Domain     : https://${DOMAIN}"
echo "  Folder     : ${APP_DIR}"
echo ""
echo "  Langkah berikutnya (wajib):"
echo "  1. Ganti APP_PASS di ${APP_DIR}/.env lalu jalankan:"
echo "     cd ${APP_DIR} && docker compose up -d --force-recreate"
echo "  2. Di Cloudflare DNS: buat A record '${DOMAIN}' -> IP VPS (Proxy: ON / Oranye)"
echo "     dan SSL/TLS -> Overview: Flexible."
echo "  3. Kunci firewall VPS (hanya buka SSH, 80, 443):"
echo "     sudo ufw allow OpenSSH && sudo ufw allow 80/tcp && sudo ufw allow 443/tcp && sudo ufw enable"
echo "=================================================="
