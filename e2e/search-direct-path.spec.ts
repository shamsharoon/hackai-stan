import { expect, test, type Page } from "@playwright/test";

import { openDemoMap, signIn, uniqueEmail } from "./helpers";
import { addLink, startMap, waitForMap } from "./mapping-helpers";
import {
  entityOnMap,
  pathCards,
  personOnMap,
  searchFor,
} from "./search-helpers";

const TIME_LIMIT_MS = 2000;
const PROGRESS_POLL = /\/api\/trpc\/[^?]*research\.progress/;

function countSearchCalls(page: Page): { count: number } {
  const calls = { count: 0 };
  page.on("request", (request) => {
    if (request.url().includes("search.run")) {
      calls.count += 1;
    }
  });
  return calls;
}

test("searching a company someone works at lights the path, with the why, a source and an ask", async ({
  page,
}) => {
  await signIn(page, uniqueEmail("direct"));
  await openDemoMap(page);
  await searchFor(page, "Notion");

  await expect(page.getByTestId("network-map")).toHaveAttribute(
    "data-highlighted",
    "true",
  );
  const priya = personOnMap(page, "Priya Raman");
  await expect(priya).toHaveAttribute("data-lit", "true");
  await expect(priya).toBeInViewport();
  await expect(entityOnMap(page, "Notion")).toHaveAttribute("data-lit", "true");

  const offPath = personOnMap(page, "Marcus Delgado");
  await expect(offPath).toHaveAttribute("data-lit", "false");
  await expect(priya).toHaveCSS("opacity", "1");
  await expect(offPath).not.toHaveCSS("opacity", "1");

  const topCard = pathCards(page).first();
  await expect(topCard.getByTestId("path-person")).toHaveText("Priya Raman");
  await expect(topCard.getByTestId("path-why")).toContainText(
    "Bought your program, commented 6 times",
  );
  await expect(topCard.getByTestId("path-why")).toContainText("now at Notion");
  const source = topCard.getByTestId("path-source").first();
  await expect(source).toHaveAttribute("href", /^https?:\/\//);
  await expect(source).toHaveAttribute("target", "_blank");

  await expect(page.getByTestId("ask-to")).toHaveText("Priya Raman");
  await expect(page.getByTestId("ask-subject")).toHaveValue(/Notion/);
  await expect(page.getByTestId("ask-body")).toHaveValue(/Hi Priya/);
  await expect(page.getByTestId("ask-body")).toHaveValue(/Notion/);
});

test("the lit path and the ask show in under 2 seconds", async ({ page }) => {
  await signIn(page, uniqueEmail("direct-time"));
  await openDemoMap(page);

  // The test server is `next dev`, which builds the search route the first
  // time it is called. One search first, so the clock times the search and
  // not the build.
  await searchFor(page, "Stripe");

  const input = page.getByTestId("search-input");
  await input.fill("Notion");
  const startedAt = Date.now();
  await input.press("Enter");
  await expect(
    page
      .locator('[data-testid="map-node-person"][data-lit="true"]')
      .filter({ hasText: "Priya Raman" }),
  ).toBeVisible();
  await expect(page.getByTestId("ask-body")).toHaveValue(/Hi Priya/);
  const elapsedMs = Date.now() - startedAt;

  const onScreen = await page.getByTestId("result-time").textContent();
  console.log(
    `[search-direct-path] Enter to lit path and ask: ${String(elapsedMs)} ms (the page shows ${onScreen ?? "?"} for the search itself)`,
  );
  expect(elapsedMs).toBeLessThan(TIME_LIMIT_MS);
});

test("a link with ?q= opens straight on the result and searches once", async ({
  page,
}) => {
  await signIn(page, uniqueEmail("direct-link"));
  const searchCalls = countSearchCalls(page);

  await page.goto("/maps/demo-map?q=Maya+Okafor&goal=promote");

  await expect(page.getByTestId("search-input")).toHaveValue("Maya Okafor");
  await expect(page.getByTestId("goal-promote")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(pathCards(page).first()).toContainText("Farah Qureshi");
  await expect(page.getByTestId("ask-body")).toHaveValue(/Maya Okafor/);
  expect(searchCalls.count).toBe(1);
});

test("a link with ?q= to a map that is still mapping searches once when the map opens", async ({
  page,
}) => {
  await signIn(page, uniqueEmail("direct-link-mapping"));
  await page.route(PROGRESS_POLL, (route) => route.abort());
  await page.goto("/maps/new");
  await addLink(page, "https://github.com/example-creator");
  const mapId = await startMap(page);
  const searchCalls = countSearchCalls(page);

  await page.goto(`/maps/${mapId}?q=Shopify`);
  await expect(page.getByTestId("map-status")).toHaveAttribute(
    "data-status",
    "MAPPING",
  );
  await page.unroute(PROGRESS_POLL);
  await waitForMap(page);

  await expect(page.getByTestId("search-input")).toHaveValue("Shopify");
  await expect(pathCards(page).first()).toContainText("now at Shopify");
  expect(searchCalls.count).toBe(1);
});

test("a company nobody is tied to says there is no path", async ({ page }) => {
  await signIn(page, uniqueEmail("direct-none"));
  await openDemoMap(page);
  await searchFor(page, "Acme Robotics");

  await expect(page.getByTestId("no-path")).toContainText("Acme Robotics");
  await expect(pathCards(page)).toHaveCount(0);
  await expect(page.getByTestId("network-map")).toHaveAttribute(
    "data-highlighted",
    "false",
  );
});
