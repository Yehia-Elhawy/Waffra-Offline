#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] Node.js is not installed. Please install Node.js LTS from https://nodejs.org/"
  exit 1
fi

echo "Starting Wafra Offline Server on http://localhost:3000 ..."
(sleep 1 && (open "http://localhost:3000" 2>/dev/null || xdg-open "http://localhost:3000" 2>/dev/null || true)) &

node "./server.cjs"
