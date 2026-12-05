#!/usr/bin/env bash
# Gets this checkout ready to run, from any state, including a fresh clone:
# packages, the local Supabase stack, .env, this checkout's database,
# migrations and the demo seed. Safe to run again and again.
#
# One Supabase stack (project "warm-path", ports 544xx) serves every checkout on
# the machine. Sign-in users are shared. Each checkout gets its own database
# inside that stack, named after its folder, so parallel worktrees never share rows.
set -euo pipefail

cd "$(dirname "$0")/.."

say() {
  echo "prepare-env: $*" >&2
}

if [ ! -d node_modules ] || [ pnpm-lock.yaml -nt node_modules/.modules.yaml ]; then
  say "installing packages"
  pnpm install >&2
fi
# The Prisma client is generated code and not in git. Rebuild it when it is
# missing or older than the schema.
if [ ! -d src/generated/prisma ] || [ prisma/schema.prisma -nt src/generated/prisma/client.ts ]; then
  pnpm exec prisma generate >&2
fi

touch .env

# Prints the value of KEY from .env, without quotes. Empty when missing.
env_file_value() {
  local line
  line="$(grep -E "^$1=" .env | tail -n 1 || true)"
  line="${line#"$1"=}"
  line="${line%\"}"
  line="${line#\"}"
  echo "$line"
}

# Adds KEY to .env only when it has no value yet. A value that is already there
# is never replaced.
set_if_missing() {
  local key="$1" value="$2"
  if [ -n "$(env_file_value "$key")" ]; then
    return
  fi
  grep -v -E "^${key}=" .env > .env.tmp || true
  # Keep the last line of the old file from running into the new one.
  if [ -s .env.tmp ] && [ -n "$(tail -c 1 .env.tmp)" ]; then
    echo >> .env.tmp
  fi
  echo "${key}=\"${value}\"" >> .env.tmp
  mv .env.tmp .env
  say "wrote ${key} to .env"
}

uses_local_supabase() {
  local url
  url="$(env_file_value NEXT_PUBLIC_SUPABASE_URL)"
  case "$url" in
    "" | http://127.0.0.1:* | http://localhost:*) return 0 ;;
    *) return 1 ;;
  esac
}

# Prints KEY from `supabase status`. Empty when the stack is not running.
supabase_status_value() {
  local line
  line="$(echo "$SUPABASE_STATUS" | grep -E "^$1=" | tail -n 1 || true)"
  line="${line#"$1"=}"
  line="${line%\"}"
  line="${line#\"}"
  echo "$line"
}

read_supabase_status() {
  SUPABASE_STATUS="$(supabase status -o env 2>/dev/null || true)"
  [ -n "$(supabase_status_value API_URL)" ]
}

if uses_local_supabase; then
  if ! command -v supabase >/dev/null; then
    say "the Supabase CLI is not installed. Run: brew install supabase/tap/supabase"
    exit 1
  fi

  if ! read_supabase_status; then
    say "starting the local Supabase stack (first start pulls images and can take a few minutes)"
    # Another checkout may be starting the same stack right now. If this start
    # loses that race, the status check below still finds the stack.
    supabase start >&2 || true
    waited=0
    until read_supabase_status; do
      waited=$((waited + 1))
      if [ "$waited" -gt 60 ]; then
        say "the Supabase stack did not come up. Is Docker running? Try: supabase start"
        exit 1
      fi
      sleep 2
    done
  fi

  db_url="$(supabase_status_value DB_URL)"
  local_db_prefix="${db_url%/*}/"
  folder="$(basename "$PWD" | tr '[:upper:]' '[:lower:]' | tr -c 'a-z0-9\n' '_')"

  set_if_missing NEXT_PUBLIC_SUPABASE_URL "$(supabase_status_value API_URL)"
  set_if_missing NEXT_PUBLIC_SUPABASE_ANON_KEY "$(supabase_status_value ANON_KEY)"
  set_if_missing SUPABASE_SERVICE_ROLE_KEY "$(supabase_status_value SERVICE_ROLE_KEY)"
  set_if_missing DATABASE_URL "${local_db_prefix}warmpath_${folder}"

  database_url="$(env_file_value DATABASE_URL)"
  case "$database_url" in
    "$local_db_prefix"*)
      database_name="${database_url#"$local_db_prefix"}"
      project_id="$(sed -n -E 's/^project_id = "(.*)"$/\1/p' supabase/config.toml)"
      db_container="supabase_db_${project_id}"
      exists="$(docker exec "$db_container" psql -U postgres -tAc \
        "select 1 from pg_database where datname = '${database_name}'")"
      if [ "$exists" != "1" ]; then
        docker exec "$db_container" psql -U postgres -qc "create database \"${database_name}\"" >&2
        say "created database ${database_name}"
      fi
      ;;
  esac
fi

pnpm exec prisma migrate deploy >&2
pnpm exec prisma db seed >&2
