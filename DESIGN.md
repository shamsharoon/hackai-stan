# Design

Shared taste lives in `~/.codex/DESIGN.md` and the `shams-design` skill. This file holds what is specific to Warm Path.

## Look

- Tokens come from `@shamsharoon/base` (`src/app/globals.css`): warm paper, near-black ink, hairlines. Do not add new greys or colours.
- One accent, the link blue (`--ring`, `--brand`). It marks focus, selection and a lit path. Everything else is ink at different weights.
- DM Sans for all text and controls. Instrument Serif only for the "Warm Path" wordmark.
- Hairlines over boxes. Group with spacing first, then a hairline. No card inside a card.
- Section labels use `SectionLabel` (small mono caps with a rule). Rows that are tapped are 44px tall.
- Copy is short. One line or nothing. No em dashes.

## Pages

- Front page (`/`): a product landing page built from the `saas-landing` parts. Header, hero, How it works, three goals, What it reads, a closing prompt, a small footer. Signed-in visitors are redirected into the app.
- Sign-in lives in the hero: the email field and the button, stacked. The "check your email" state replaces the form in place. There is one form on the page. The header link and the closing button scroll to it and focus the email field.
- Map your network (`/maps/new`) and Settings: the narrow 640px column from `PageShell`.
- Map page (`/maps/[id]`): a workbench. `AppShell wide` uses the full window. The goal switch and the search box come first, across the top. The network map is the dominant surface and the results panel (paths, why, the ask) sits beside it. From 1280px wide the two fill the rest of the window and each scrolls on its own, so the search, the lit path and the ask share one view. Before a search there is no panel and the map takes the full width. Narrower, and on a phone, the panel stacks under the search and above the map, and the page scrolls.
- Header: the wordmark on the left (`components/shell/Wordmark.tsx`: the small path mark from the tab icon, then the serif name), links on the right. The landing page and the app share it, 32px from the top.

## Network map

- Follows the team slides (`stan-slides/components/demos/network-graph.tsx` and `map-demo.tsx`): sources on the left, people in the middle, companies on the right.
- Solid lines for a current job, dashed for a past job and for anything on a 2-hop path.
- A search dims everything except the path. The lit path uses the one accent.
- A company several people share shows a count, like "Shopify ×4".
- Each person shows how you know them (bought, commented 6 times, collabed) and a source link.
- The data attributes in `src/features/map-view/types.ts` are the contract with the browser tests. A redraw keeps them.

## Landing page and demos

- The four graphics are the demos from the team slides, ported to `src/features/landing/demos/`: the map search (hero), the pipeline, the three goal stories, the network graph. Change them there, in the same family, instead of drawing a new kind of graphic.
- Demos are built with the Stageshow kit (`src/components/stageshow`, vendored, see the `stageshow` skill). `demos/demo.css` maps the kit's colours onto the page tokens, so a demo never brings its own greys.
- Every demo loops. A loop rests on its finished picture, clears with a cause (the search field empties, or what was built fades while its frame stays), and builds again. The three goal stories take turns, so one moves at a time.
- The kit pauses a demo off screen and shows its `poster` under reduced motion. The poster is always the finished picture.
- Each demo has a phone design, used when its box is under 560px wide. It is a second layout at 358px, not the desktop one shrunk. Sizes are in `demos/sizes.ts`.
- Demos sit on the page, not in cards. Columns are split by hairlines.
- The hero demo ships with the page. The others load when scrolled near (`landing/Demos.tsx`), and the page holds a box of the right size until they do.
- Copy on the page says only what `SPEC.md` says. Made-up people or numbers are labelled as examples.
- Check changes with `pnpm exec tsx scripts/landing-shots.ts` (screenshots) and `scripts/landing-film.sh` (the Stageshow rehearsal check), then look at the images.

## Components

- Install from `@shamsharoon` first (`npx shadcn@latest add @shamsharoon/<name>`), then stock shadcn, then custom.
- Already here: `page-shell`, `section-label`, `settings-row`, `copy-button`, `fancy-link`, `empty-state`, `saas-landing`, `stageshow-kit`, and the `ui/` primitives.
- Feedback shows in place (a "Copied" label, a status line), not in a toast.
- Every clickable thing has a pointer cursor, a soft hover and a visible focus ring. Motion is 150ms and off under reduced motion.
