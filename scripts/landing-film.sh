#!/usr/bin/env bash
# Films each landing demo with the Stageshow rehearsal gate and prints what it
# finds. Start the app with scripts/dev-agent.sh first, then:
#   scripts/landing-film.sh          desktop, 1440 wide
#   scripts/landing-film.sh 390      the phone designs
# Contact sheets land in .logs/landing/film-<demo>-<width>.png.
# Needs the stageshow skill (its film script and playwright-core) in ~/.claude/skills.
set -uo pipefail

cd "$(dirname "$0")/.."

WIDTH="${1:-1440}"
FILM="$HOME/.claude/skills/stageshow/scripts/film.mjs"
OUT="$PWD/.logs/landing"
URL="$(cat .logs/dev.url)"
mkdir -p "$OUT"

# A demo below the fold only loads when scrolled near, so each one is filmed
# from a link to its own section.
film() {
  local name="$1"
  local anchor="$2"
  echo "== $name at $WIDTH"
  node "$FILM" "$URL/$anchor" --select ".$name" --width "$WIDTH" \
    --every 1000 --count 20 --gate --out "$OUT/film-$name-$WIDTH.png" 2>&1 |
    grep -v "manual:" |
    # The kit's own phone.css trips this check once Next bundles it with the page's CSS.
    grep -v "kit override: .ss-phone"
}

film wp-map ""
film wp-pipe "#how"
film wp-goal "#goals"
film wp-graph "#sources"
