#!/usr/bin/env bash
# Menyalin api/openapi.yaml dari repo backend lalu men-generate tipe client.
# Pemakaian:
#   ./scripts/sync-openapi.sh                      # ambil dari ../PARK-ON-BACKEND
#   ./scripts/sync-openapi.sh /path/ke/backend     # folder repo backend lain
#   ./scripts/sync-openapi.sh --github [ref]       # ambil dari GitHub (default main)
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ "${1:-}" == "--github" ]]; then
  ref="${2:-main}"
  curl -fsSL "https://raw.githubusercontent.com/bayuleo/PARK-ON-BACKEND/${ref}/api/openapi.yaml" -o api/openapi.yaml
else
  src="${1:-../PARK-ON-BACKEND}"
  cp "${src}/api/openapi.yaml" api/openapi.yaml
fi

npx openapi-typescript api/openapi.yaml -o src/api/schema.d.ts
grep -m1 '^  version:' api/openapi.yaml
