#!/usr/bin/env bash
# Gracefully stops the services started by dev-up.sh (SIGTERM -> 20 s drain, then SIGKILL).
set -uo pipefail
cd "$(dirname "$0")/.."
for name in ai identity commerce; do
  f=.run/$name.pid; [[ -f $f ]] || continue
  pid=$(cat "$f")
  # Only signal the process if it is still our service; a stale PID may now belong to something else.
  pat="littlenest.$name"; [[ $name == ai ]] && pat="services/ai/.venv"
  if ps -p "$pid" -o args= 2>/dev/null | grep -qi "$pat"; then
    kill -TERM "$pid"
    for _ in $(seq 1 25); do kill -0 "$pid" 2>/dev/null || break; sleep 1; done
    kill -0 "$pid" 2>/dev/null && { echo "$name did not stop in time, killing"; kill -KILL "$pid"; } || echo "Stopped $name (pid $pid)"
  fi
  rm -f "$f"
done
