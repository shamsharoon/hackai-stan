# Warm Path (HackAI by Stan)

Goal: help a creator reach a bigger creator, a brand or a local shop through someone they already know. Map their network with Autumn, find the warm path, explain it with sources, and draft the ask. It must run live for the judges. Full spec: `SPEC.md`. Feature checklist: `features.json`.

Active plan: `docs/plans/active/2026-12-05-build-v1.md`

## Where I stopped

v1 is live at https://warm-path-tawny.vercel.app from branch `v1`: sign-in, mapping with Autumn, search, the ask, the map, the eve agent and the MCP tool are merged and tested (117 unit tests, 51 browser tests). Three workers are still out: live second hop with Grow your network, a speed pass, and a fix for the model losing names.

## Next action

Merge those three, run `/pstack:no-comments`, redeploy, flip `passes` in `features.json` with proof, open the PR.

## Backlog

Stan buyer CSV import · top commenters as a source · real second-degree maps for teammates · team slides at https://stan.shamsharoon.com
