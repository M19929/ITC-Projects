#!/usr/bin/env bash
# Rebuild a clean demo database: drop LittleNestDB (and the photos uploaded into it), start both services
# (Commerce re-creates the schema + reference data, Identity the admin), then load the demo catalog.
# Run it after the test suites (they create "Pending …"/"Live Shop …" sellers, test orders, extra products)
# to get back to exactly the storefront catalog: 6 sellers, 58 products, the demo parent and reviewers.
#   scripts/reset-demo.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
step() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }
envval() { grep -E "^$1=" .env | head -1 | cut -d= -f2- | sed -E 's/[[:space:]]+#.*$//'; }
[[ -f .env ]] || { echo "Missing .env: copy .env.example to .env and fill it in first." >&2; exit 1; }

step "1/4 Stop services"
scripts/dev-down.sh

step "2/4 Drop LittleNestDB and uploaded product photos"
docker start littlenest-sql >/dev/null 2>&1 || docker compose --env-file .env up -d sql
for i in $(seq 1 30); do
  docker exec littlenest-sql /opt/mssql-tools18/bin/sqlcmd -C -b -S localhost -U sa -P "$(envval SA_PASSWORD)" -Q "SELECT 1" >/dev/null 2>&1 && break
  sleep 2
done
docker exec littlenest-sql /opt/mssql-tools18/bin/sqlcmd -C -b -S localhost -U sa -P "$(envval SA_PASSWORD)" \
  -Q "IF DB_ID('LittleNestDB') IS NOT NULL BEGIN ALTER DATABASE LittleNestDB SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE LittleNestDB; END; SELECT 'dropped' AS result"
# Only files written by ProductImageStorage (32 hex chars, no dashes); never the images shipped with the repo.
find services/commerce/LittleNest.Commerce.Web/wwwroot/images/products -maxdepth 1 -type f \
  -regextype posix-extended -regex '.*/[0-9a-f]{32}\.(png|jpg|jpeg|webp)' -delete

step "3/4 Start services (migrations + reference data + admin)"
scripts/dev-up.sh

step "4/4 Load the demo catalog"
node scripts/seed-demo-catalog.mjs

step "Clean demo database ready"
