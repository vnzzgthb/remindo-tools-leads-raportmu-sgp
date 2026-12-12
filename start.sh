#!/usr/bin/env bash
set -e

cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] Node.js belum terinstall. Install Node.js 18+ terlebih dahulu."
  exit 1
fi

if [ ! -d "node_modules" ]; then
  echo "[INFO] Menginstall dependencies..."
  npm install
fi

if [ ! -f "Database/Database.xlsx" ] && [ -f "Database/Database.example.xlsx" ]; then
  echo "[INFO] Menyalin Database.example.xlsx ke Database/Database.xlsx..."
  cp Database/Database.example.xlsx Database/Database.xlsx
fi

echo "[INFO] Menjalankan Remindo Tools di http://localhost:${PORT:-3000} ..."
node server.cjs
