#!/usr/bin/env bash
set -euo pipefail

SERVICE_NAME="remindo-tools"
CF_SERVICE_NAME="remindo-cloudflared"
APP_DIR="$(cd "$(dirname "$0")" && pwd)"
PURGE="${1:-}"

SUDO=""
if [ "$(id -u)" -ne 0 ] && command -v sudo >/dev/null 2>&1; then
  SUDO="sudo"
fi

echo "=================================================="
echo "  Remindo Tools — Linux Uninstaller"
echo "=================================================="

if command -v systemctl >/dev/null 2>&1 && [ -d /run/systemd/system ]; then
  for svc in "${SERVICE_NAME}" "${CF_SERVICE_NAME}"; do
    if $SUDO systemctl list-unit-files | grep -q "^${svc}\.service"; then
      echo "[INFO] Menghentikan & menghapus service ${svc}..."
      $SUDO systemctl stop "${svc}" 2>/dev/null || true
      $SUDO systemctl disable "${svc}" 2>/dev/null || true
      $SUDO rm -f "/etc/systemd/system/${svc}.service"
    fi
  done
  $SUDO systemctl daemon-reload
  $SUDO systemctl reset-failed 2>/dev/null || true
fi

if [ "$PURGE" = "--purge" ]; then
  echo "[INFO] Menghapus seluruh folder aplikasi: ${APP_DIR}"
  cd "$HOME"
  rm -rf "$APP_DIR"
  echo "[OK] Remindo Tools dan seluruh datanya telah dihapus."
else
  echo "[OK] Service Remindo Tools telah dihentikan dan dihapus."
  echo ""
  echo "Folder aplikasi masih dipertahankan agar Database.xlsx aman:"
  echo "  ${APP_DIR}"
  echo ""
  echo "Untuk menghapus folder & data sepenuhnya, jalankan:"
  echo "  rm -rf \"${APP_DIR}\""
fi
