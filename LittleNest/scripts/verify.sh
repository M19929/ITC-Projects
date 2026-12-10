#!/usr/bin/env bash
# Full verification: zero-warning build, unit tests, schema tests, Playwright API/browser suite, then the
# schema/materialization tests again over the data the e2e suite wrote.
#   scripts/verify.sh             use the running services (starts them if needed)
#   scripts/verify.sh --reset-db  drop LittleNestDB first: proves migrations + seeding from an empty database
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
step() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }
envval() { grep -E "^$1=" .env | head -1 | cut -d= -f2- | sed -E 's/[[:space:]]+#.*$//'; }

if [[ "${1:-}" == "--reset-db" ]]; then
  step "Reset: stop services and drop LittleNestDB"
  scripts/dev-down.sh
  docker exec littlenest-sql /opt/mssql-tools18/bin/sqlcmd -C -b -S localhost -U sa -P "$(envval SA_PASSWORD)" \
    -Q "IF DB_ID('LittleNestDB') IS NOT NULL BEGIN ALTER DATABASE LittleNestDB SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE LittleNestDB; END; SELECT 'dropped' AS result"
  # Only files written by ProductImageStorage (32 hex chars, no dashes); never the images shipped with the repo.
  find services/commerce/LittleNest.Commerce.Web/wwwroot/images/products -maxdepth 1 -type f \
    -regextype posix-extended -regex '.*/[0-9a-f]{32}\.(png|jpg|jpeg|webp)' -delete
fi

step "1/7 Build (warnings are errors)"
dotnet build LittleNest.sln -nologo --no-incremental -p:TreatWarningsAsErrors=true -clp:Summary 2>&1 | tail -5

step "2/7 Start services (Commerce applies migrations + seeds, Identity seeds the admin, AI service)"
scripts/dev-up.sh 2>&1 | grep -vE '^\s*$|Build succeeded|Warning\(s\)|Error\(s\)|Time Elapsed|Building solution'

echo "Loading the demo catalog (58 products, sellers, demo parent) for the AI and storefront checks"
node scripts/seed-demo-catalog.mjs 2>&1 | tail -2

step "3/7 Unit tests (shared library: config, auth, service client)"
dotnet test tests/LittleNest.Shared.Tests --no-build -nologo 2>&1 | grep -E 'Passed!|Failed!|Failed '

step "4/7 Schema compatibility tests (real SQL Server)"
dotnet test tests/LittleNest.Integration.Tests --no-build -nologo 2>&1 | grep -E 'Passed!|Failed!|Failed |PROBLEM|MISSING'

step "5/7 AI service tests (pytest: engine unit tests + HTTP contract against the real database)"
services/ai/.venv/bin/python -m pytest -q -rfs -p no:cacheprovider services/ai/tests 2>&1 | grep -E "passed|failed|FAILED|SKIPPED|Error"

step "6/7 Playwright API + browser suite (Identity, Commerce, AI)"
(cd tests/e2e && { [[ -d node_modules ]] || npm ci --no-audit --no-fund >/dev/null; } && npx playwright test --trace off)

step "7/7 Schema tests again: Identity reads every row written by the e2e suite"
dotnet test tests/LittleNest.Integration.Tests --no-build -nologo --logger "console;verbosity=detailed" 2>&1 \
  | grep -E 'row\(s\) read|Materialized|Passed!|Failed!|Failed ' | grep -vE ' 0 row\(s\)'

step "All checks passed"
