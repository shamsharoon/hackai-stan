# AGENTS.md

Read `SPEC.md`, `PLAN.md` and `features.json` first. "Done" means every feature in `features.json` passes.

## features.json rules
- Only change `passes`. Never delete, reword, or reorder features without asking the user.
- Set `passes: true` only after the steps were run for real (browser test or by hand) and the proof is in the plan's Decision Log.

## Hackathon rule
- No app code before hacking begins at midnight Friday. Planning docs only until then.
- This is a hackathon build. No CI, no git hooks, lint is the Next default. Keep TypeScript strict.

## Run it
- Run `scripts/dev-agent.sh` before new work. It works from a fresh clone with no `.env`: it installs packages, starts the local Supabase stack (project `warm-path`, ports 544xx, needs Docker), fills missing `.env` keys, creates this checkout's own database, migrates, seeds the demo map, and starts `next dev` on a free port from 3000 up. The last line it prints is the URL.
- When something fails, read `.logs/dev.log` first. Browser test servers log to `.logs/e2e-fake.log` and `.logs/e2e-nokeys.log`.
- Sign-in in dev: submit an email on `/`, then open the link from the `[dev sign-in] <email> <url>` line in the server log. No email is sent.
- `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm db:seed` (safe to repeat), `pnpm test:e2e`.

## Code rules
- Prisma only inside the owning feature's `src/features/<feature>/db/dbUtils.ts`, on its `DB_UTILS` object. Other code calls those functions.
- Expected failures return a `ts-results` Result with an error from `src/server/errors.ts`. tRPC procedures end with `return unwrap(result)`.
- Parse outside data with Zod `safeParse` at the boundary.
- tRPC: one router per feature in `src/features/<feature>/router.ts`. Add procedures there, never in `src/server/api/root.ts`. Use `protectedProcedure`, which puts the viewer (`{ id, email }`) in `ctx.viewer`.
- Anything that sets a cookie is a server action, not a tRPC procedure, because the tRPC link streams its response.
- Server components get the user with `getViewer()` or `requireViewer()` from `src/features/auth/viewer.ts`. The user id is the Supabase user id.
- shadcn components come from `@shamsharoon` first, then stock shadcn, then custom. Read `DESIGN.md` before UI work.

## Browser tests
- Tests live in `e2e/<feature-id>.spec.ts`, one file per id in `features.json`. A spec that must run with no keys is named `e2e/<feature-id>.nokeys.spec.ts`.
- Two servers run: `fake` (`AUTUMN_FAKE=1`) for normal specs and `nokeys` (no Autumn key, no fake, no OpenRouter key) for `*.nokeys.spec.ts`. Neither one sees the real keys in `.env`.
- Helpers in `e2e/helpers.ts`: `uniqueEmail()`, `signIn(page, email)`, `openDemoMap(page)`. Use a new email per test.
- One spec: `pnpm test:e2e e2e/signin-magic-link.spec.ts`. One project: `pnpm test:e2e --project=nokeys`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
