#!/usr/bin/env bash
# Build dan jalankan web admin di dev server kantor (WSL Ubuntu), mode produksi.
# Aman dijalankan berulang kali, mis. setelah `git pull`.
#
# Pemakaian:  ./scripts/dev-server-up.sh
# Hasil:      http://<IP dev server>:8090  (default 192.168.100.37:8090)
#
# Variabel opsional: PARKON_WEB_PORT (default 8090), PARKON_API_URL (default http://127.0.0.1:8080).
set -euo pipefail

cd "$(dirname "$0")/.."
COMPOSE=(docker compose -f deploy/compose.dev.yml -p parkon-web)
PORT="${PARKON_WEB_PORT:-8090}"
export PARKON_WEB_PORT="$PORT"
export PARKON_API_URL="${PARKON_API_URL:-http://127.0.0.1:8080}"
PARKON_WEB_VERSION="$(git rev-parse --short HEAD 2>/dev/null || echo dev)"
export PARKON_WEB_VERSION

step() { printf '\n==> %s\n' "$*"; }
die()  { printf 'GAGAL: %s\n' "$*" >&2; exit 1; }

command -v docker >/dev/null || die "docker tidak ditemukan"
command -v curl   >/dev/null || die "curl tidak ditemukan"

step "Cek API backend di $PARKON_API_URL"
if curl -fsS -m 3 "$PARKON_API_URL/readyz" >/dev/null; then
  echo "API siap"
else
  echo "PERINGATAN: API belum siap. Web admin tetap dijalankan, tetapi login akan gagal sampai API hidup."
fi

if ss -ltn "sport = :$PORT" 2>/dev/null | grep -q LISTEN && ! "${COMPOSE[@]}" ps -q web-admin | grep -q .; then
  die "port $PORT sudah dipakai proses lain. Pilih port lain: PARKON_WEB_PORT=8091 $0"
fi

step "Build image (pertama kali bisa 3-6 menit; berikutnya lebih cepat)"
"${COMPOSE[@]}" build

step "Menjalankan web admin (versi $PARKON_WEB_VERSION) di port $PORT"
"${COMPOSE[@]}" up -d --remove-orphans

step "Menunggu web admin siap"
for _ in $(seq 1 30); do
  if out="$(curl -fsS -m 2 "http://127.0.0.1:$PORT/api/health" 2>/dev/null)"; then
    echo "$out"
    ip="$(hostname -I 2>/dev/null | awk '{print $1}')"
    printf '\nSiap: http://%s:%s\n' "${ip:-127.0.0.1}" "$PORT"
    # Bersihkan image lama yang tidak terpakai supaya SSD 128 GB tidak penuh.
    docker image prune -f >/dev/null || true
    exit 0
  fi
  sleep 2
done
"${COMPOSE[@]}" logs --tail 50 web-admin
die "web admin tidak merespons di port $PORT"
