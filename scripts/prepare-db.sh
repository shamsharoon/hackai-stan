#!/usr/bin/env bash
# Makes sure this checkout has a migrated, seeded database.
#
# DATABASE_URL comes from the environment, then from .env. When neither has one,
# this starts a local Postgres cluster shared by every checkout on the machine and
# gives this checkout its own database, then writes the URL to .env.
set -euo pipefail

cd "$(dirname "$0")/.."

PG_DIR="${WARM_PATH_PG_DIR:-$HOME/.cache/warm-path/pg}"
PG_PORT="${WARM_PATH_PG_PORT:-54329}"
LOCAL_PREFIX="postgresql://postgres@127.0.0.1:${PG_PORT}/"

read_env_file_url() {
  if [ ! -f .env ]; then
    return
  fi
  local line
  line="$(grep -E '^DATABASE_URL=' .env | tail -n 1 || true)"
  line="${line#DATABASE_URL=}"
  line="${line%\"}"
  line="${line#\"}"
  echo "$line"
}

local_database_name() {
  local folder
  folder="$(basename "$PWD" | tr '[:upper:]' '[:lower:]' | tr -c 'a-z0-9\n' '_')"
  echo "warmpath_${folder}"
}

pg_bin() {
  # libpq ships initdb and pg_ctl without the server, so look next to `postgres`.
  local server
  server="$(command -v postgres || true)"
  if [ -z "$server" ]; then
    echo "prepare-db: Postgres is not installed. Install it (brew install postgresql@18) or set DATABASE_URL." >&2
    exit 1
  fi
  dirname "$server"
}

start_local_cluster() {
  local bin lock
  bin="$(pg_bin)"
  lock="${PG_DIR}.lock"
  mkdir -p "$(dirname "$PG_DIR")"

  # Several checkouts may run this at once. mkdir is atomic, so one of them wins.
  local waited=0
  until mkdir "$lock" 2>/dev/null; do
    local holder
    holder="$(cat "$lock/pid" 2>/dev/null || true)"
    waited=$((waited + 1))
    # A lock is stale when its owner is gone, or never wrote its pid.
    if [ -n "$holder" ] && ! kill -0 "$holder" 2>/dev/null; then
      rm -rf "$lock"
      continue
    fi
    if [ -z "$holder" ] && [ "$waited" -gt 20 ]; then
      rm -rf "$lock"
      continue
    fi
    if [ "$waited" -gt 120 ]; then
      echo "prepare-db: timed out waiting for $lock" >&2
      exit 1
    fi
    sleep 0.5
  done
  echo "$$" > "$lock/pid"
  trap 'rm -rf "'"$lock"'"' EXIT

  if [ ! -f "$PG_DIR/PG_VERSION" ]; then
    "$bin/initdb" -D "$PG_DIR" -U postgres --auth=trust >/dev/null
  fi
  if ! "$bin/pg_ctl" -D "$PG_DIR" status >/dev/null 2>&1; then
    "$bin/pg_ctl" -D "$PG_DIR" -l "$PG_DIR/server.log" \
      -o "-p ${PG_PORT} -c listen_addresses=127.0.0.1" -w start >/dev/null
  fi

  rm -rf "$lock"
  trap - EXIT
}

create_local_database() {
  local bin name exists
  bin="$(pg_bin)"
  name="$1"
  exists="$("$bin/psql" -h 127.0.0.1 -p "$PG_PORT" -U postgres -d postgres -tAc \
    "select 1 from pg_database where datname = '${name}'")"
  if [ "$exists" != "1" ]; then
    # Two checkouts never share a name, so a failure here is a real error.
    "$bin/createdb" -h 127.0.0.1 -p "$PG_PORT" -U postgres "$name"
  fi
}

url="${DATABASE_URL:-}"
if [ -z "$url" ]; then
  url="$(read_env_file_url)"
fi
if [ -z "$url" ]; then
  url="${LOCAL_PREFIX}$(local_database_name)"
  echo "DATABASE_URL=\"${url}\"" >> .env
  echo "prepare-db: wrote DATABASE_URL to .env"
fi

case "$url" in
  "$LOCAL_PREFIX"*)
    start_local_cluster
    create_local_database "${url#"$LOCAL_PREFIX"}"
    ;;
esac

export DATABASE_URL="$url"
pnpm exec prisma migrate deploy
pnpm exec prisma db seed
