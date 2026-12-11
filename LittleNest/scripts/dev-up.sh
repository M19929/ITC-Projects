#!/usr/bin/env bash
# Builds and starts the LittleNest backends (Commerce, Identity, AI) in the background, then waits until /health/ready is green.
# Logs: .logs/{commerce,identity,ai}.log   PIDs: .run/*.pid   Stop with scripts/dev-down.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# Same settings file the services read: $LITTLENEST_ENV_FILE if set (relative to where you run this), else ./.env.
ENV_FILE="${LITTLENEST_ENV_FILE:-$ROOT/.env}"
[[ "$ENV_FILE" == /* || "$ENV_FILE" =~ ^[A-Za-z]: ]] || ENV_FILE="$PWD/$ENV_FILE"
cd "$ROOT"
[[ -f "$ENV_FILE" ]] || { echo "Missing $ENV_FILE - run: cp .env.example .env  (then fill the CHANGE_ME values), or set LITTLENEST_ENV_FILE"; exit 1; }
export LITTLENEST_ENV_FILE="$ENV_FILE"  # the services (started from their own folders) read the same file
envval() { grep -E "^$1=" "$ENV_FILE" | head -1 | cut -d= -f2- | sed -E 's/[[:space:]]+#.*$//' | tr -d '\r'; }  # no `source`: values contain ';'
LITTLENEST_COMMERCE_PORT=$(envval LITTLENEST_COMMERCE_PORT); LITTLENEST_IDENTITY_PORT=$(envval LITTLENEST_IDENTITY_PORT)
LITTLENEST_COMMERCE_BASE_URL=$(envval LITTLENEST_COMMERCE_BASE_URL); LITTLENEST_IDENTITY_BASE_URL=$(envval LITTLENEST_IDENTITY_BASE_URL)
LITTLENEST_AI_PORT=$(envval LITTLENEST_AI_PORT); LITTLENEST_AI_BASE_URL=$(envval LITTLENEST_AI_BASE_URL)
LITTLENEST_AI_PORT=${LITTLENEST_AI_PORT:-5103}; LITTLENEST_AI_BASE_URL=${LITTLENEST_AI_BASE_URL:-http://localhost:$LITTLENEST_AI_PORT}
mkdir -p .logs .run

if command -v docker >/dev/null 2>&1 && ! docker ps --format '{{.Names}}' | grep -qx littlenest-sql; then
  echo "Starting SQL Server container..."
  docker compose --env-file "$ENV_FILE" up -d sql
fi

echo "Building solution..."
dotnet build LittleNest.sln -nologo -v q -clp:ErrorsOnly

# True only if the PID file points at OUR service (PIDs are reused after a reboot or container restart).
pattern() { [[ $1 == ai ]] && echo "services/ai/.venv" || echo "littlenest.$1"; }
ours() { local f=.run/$1.pid; [[ -f $f ]] && ps -p "$(cat "$f")" -o args= 2>/dev/null | grep -qi "$(pattern "$1")"; }

start() { # name project port
  local name=$1 project=$2 port=$3
  if ours "$name"; then echo "$name already running"; return; fi
  rm -f ".run/$name.pid"
  ( cd "$project" && exec dotnet bin/Debug/net10.0/$(basename "$project").dll ) > .logs/$name.log 2>&1 &
  echo $! > .run/$name.pid
  echo "Started $name (pid $(cat .run/$name.pid)) on port $port"
}
wait_ready() { # name url
  for _ in $(seq 1 90); do
    if curl -fsS "$2/health/ready" >/dev/null 2>&1; then echo "$1 ready: $(curl -s "$2/health/ready")"; return 0; fi
    kill -0 "$(cat .run/$1.pid)" 2>/dev/null || { echo "$1 exited - see .logs/$1.log"; tail -30 .logs/$1.log; exit 1; }
    sleep 1
  done
  echo "$1 not ready after 90 s - see .logs/$1.log"; exit 1
}

# Commerce first: it owns the migrations that create the shared schema.
start commerce services/commerce/LittleNest.Commerce.Web "$LITTLENEST_COMMERCE_PORT"
wait_ready commerce "$LITTLENEST_COMMERCE_BASE_URL"
start identity services/identity/LittleNest.Identity.Web "$LITTLENEST_IDENTITY_PORT"
wait_ready identity "$LITTLENEST_IDENTITY_BASE_URL"

# AI service (Python). Creates services/ai/.venv on first run. Needs Python 3.10+ and ODBC Driver 18 for SQL Server.
start_ai() {
  if ours ai; then echo "ai already running"; return; fi
  rm -f .run/ai.pid
  local py; py=$(command -v python3 || command -v python || true)
  if [[ -z $py ]]; then echo "WARNING: python3 not found - AI service not started (the storefront falls back to its built-in rules)."; return; fi
  if [[ ! -x services/ai/.venv/bin/python ]]; then
    echo "Creating services/ai/.venv and installing requirements..."
    "$py" -m venv services/ai/.venv && services/ai/.venv/bin/pip install -q -r services/ai/requirements.txt
  fi
  ( cd services/ai && exec "$ROOT/services/ai/.venv/bin/python" -m app ) > .logs/ai.log 2>&1 &
  echo $! > .run/ai.pid
  echo "Started ai (pid $(cat .run/ai.pid)) on port $LITTLENEST_AI_PORT"
  wait_ready ai "$LITTLENEST_AI_BASE_URL"
}
start_ai
