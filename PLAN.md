# Warm Path (HackAI by Stan)

Goal: help a creator reach a bigger creator, a brand or a local shop through someone they already know. Map their network with Autumn, find the warm path, explain it with sources, and draft the ask. It must run live for the judges. Full spec: `SPEC.md`. Feature checklist: `features.json`.

Active plan: `docs/plans/active/2026-12-05-build-v1.md`

## Where I stopped

Foundation is done on branch `v1`: local Supabase stack, magic-link sign-in, schema, demo seed, shell pages, and browser tests for `signin-magic-link` and `runs-without-keys` (7 pass, 1 fixme). Start the app with `scripts/dev-agent.sh`.

## Next action

Merge the three parallel workers (Autumn client, search logic, map view) onto `v1`, then run the mapping and search page workers (steps 3a and 3b of the active plan).

## Backlog

Stan buyer CSV import · top commenters as a source · real second-degree maps for teammates · team slides at https://stan.shamsharoon.com
