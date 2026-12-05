#!/usr/bin/env bash
# Starts the app from any state, including a fresh clone with no .env:
# install, database, migrations, seed, then `next dev` on a free port.
# Prints the URL when / answers 200. Server output goes to .logs/dev.log.
# Run it again and it prints the URL of the server that is already up.
set -euo pipefail

cd "$(dirname "$0")/.."

LOG_DIR=".logs"
LOG_FILE="$LOG_DIR/dev.log"
PID_FILE="$LOG_DIR/dev.pid"
URL_FILE="$LOG_DIR/dev.url"
mkdir -p "$LOG_DIR"

if [ -f "$PID_FILE" ] && [ -f "$URL_FILE" ] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null; then
  url="$(cat "$URL_FILE")"
  if [ "$(curl -s -o /dev/null -w '%{http_code}' "$url/" || true)" = "200" ]; then
    echo "dev-agent: already running"
    echo "$url"
    exit 0
  fi
  kill "$(cat "$PID_FILE")" 2>/dev/null || true
fi

if [ ! -d node_modules ] || [ pnpm-lock.yaml -nt node_modules/.modules.yaml ]; then
  pnpm install
fi

scripts/prepare-db.sh

port_is_free() {
  ! lsof -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1
}

port=3000
until port_is_free "$port"; do
  port=$((port + 1))
done
url="http://localhost:${port}"

# The server keeps running after this script exits.
nohup node_modules/.bin/next dev --port "$port" > "$LOG_FILE" 2>&1 &
server_pid=$!
echo "$server_pid" > "$PID_FILE"
echo "$url" > "$URL_FILE"

waited=0
until [ "$(curl -s -o /dev/null -w '%{http_code}' "$url/" || true)" = "200" ]; do
  if ! kill -0 "$server_pid" 2>/dev/null; then
    echo "dev-agent: the server stopped. Last lines of $LOG_FILE:" >&2
    tail -n 30 "$LOG_FILE" >&2
    exit 1
  fi
  waited=$((waited + 1))
  if [ "$waited" -gt 120 ]; then
    echo "dev-agent: no 200 from $url after 120s. See $LOG_FILE" >&2
    exit 1
  fi
  sleep 1
done

echo "dev-agent: ready, logs in $LOG_FILE, stop with: kill $server_pid"
echo "$url"
