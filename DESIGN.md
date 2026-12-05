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

- Sign-in (`/`): wordmark, one line, email, button. The "check your email" state replaces the form in place.
- Map your network (`/maps/new`) and Settings: the narrow 640px column from `PageShell`.
- Map page (`/maps/[id]`): a workbench. `AppShell wide` uses the full window. The goal switch and the search box come first, across the top. The network map is the dominant surface and the results panel (paths, why, the ask) sits beside it. From 1280px wide the two fill the rest of the window and each scrolls on its own, so the search, the lit path and the ask share one view. Before a search there is no panel and the map takes the full width. Narrower, and on a phone, the panel stacks under the search and above the map, and the page scrolls.
- Header: serif wordmark on the left, Maps and Settings on the right.

## Network map

- Follows the team slides (`stan-slides/components/demos/network-graph.tsx` and `map-demo.tsx`): sources on the left, people in the middle, companies on the right.
- Solid lines for a current job, dashed for a past job and for anything on a 2-hop path.
- A search dims everything except the path. The lit path uses the one accent.
- A company several people share shows a count, like "Shopify ×4".
- Each person shows how you know them (bought, commented 6 times, collabed) and a source link.
- The data attributes in `src/features/map-view/types.ts` are the contract with the browser tests. A redraw keeps them.

## Components

- Install from `@shamsharoon` first (`npx shadcn@latest add @shamsharoon/<name>`), then stock shadcn, then custom.
- Already here: `page-shell`, `section-label`, `settings-row`, `copy-button`, `fancy-link`, `empty-state`, and the `ui/` primitives.
- Feedback shows in place (a "Copied" label, a status line), not in a toast.
- Every clickable thing has a pointer cursor, a soft hover and a visible focus ring. Motion is 150ms and off under reduced motion.
