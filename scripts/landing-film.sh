#!/usr/bin/env bash
set -uo pipefail

cd "$(dirname "$0")/.."

WIDTH="${1:-1440}"
FILM="$HOME/.claude/skills/stageshow/scripts/film.mjs"
OUT="$PWD/.logs/landing"
URL="$(cat .logs/dev.url)"
mkdir -p "$OUT"

film() {
  local name="$1"
  local anchor="$2"
  echo "== $name at $WIDTH"
  node "$FILM" "$URL/$anchor" --select ".$name" --width "$WIDTH" \
    --every 1000 --count 20 --gate --out "$OUT/film-$name-$WIDTH.png" 2>&1 |
    grep -v "manual:" |
    grep -v "kit override: .ss-phone"
}

film wp-map ""
film wp-pipe "#how"
film wp-goal "#goals"
film wp-graph "#sources"
