#!/usr/bin/env bash
# Prints the row count of every seeded table. Run it before and after
# `pnpm db:seed` to check the seed changes nothing the second time.
set -euo pipefail

cd "$(dirname "$0")/.."

url="${DATABASE_URL:-}"
if [ -z "$url" ] && [ -f .env ]; then
  url="$(grep -E '^DATABASE_URL=' .env | tail -n 1 | sed -E 's/^DATABASE_URL="?([^"]*)"?$/\1/')"
fi
if [ -z "$url" ]; then
  echo "db-counts: no DATABASE_URL. Run scripts/dev-agent.sh first." >&2
  exit 1
fi

project_id="$(sed -n -E 's/^project_id = "(.*)"$/\1/p' supabase/config.toml)"
docker exec "supabase_db_${project_id}" psql -U postgres -d "${url##*/}" -tA -F ' ' -c '
  select $$Map$$, count(*) from "Map"
  union all select $$Person$$, count(*) from "Person"
  union all select $$Affiliation$$, count(*) from "Affiliation"
  order by 1'
