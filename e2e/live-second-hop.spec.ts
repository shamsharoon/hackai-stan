import { expect, test, type Page } from "@playwright/test";

import { openDemoMap, signIn, uniqueEmail } from "./helpers";
import {
  addLink,
  personNode,
  readNumber,
  startMap,
  waitForMap,
  waitForPastJobs,
} from "./mapping-helpers";
import { pathCards, searchFor } from "./search-helpers";

const LINK = "https://github.com/example-creator";
const RUN_TIMEOUT = 40_000;

async function mapOwnNetwork(page: Page): Promise<void> {
  await page.goto("/maps/new");
  await addLink(page, LINK);
  await startMap(page);
  await waitForMap(page);
  await waitForPastJobs(page);
  await expect(page.getByTestId("map-node-person")).toHaveCount(15);
}

async function readMapCredits(page: Page): Promise<number> {
  const text = await page.getByTestId("map-credits").innerText();
  return Number(/[\d.]+/.exec(text)?.[0] ?? "NaN");
}

async function readSavedMapCredits(page: Page): Promise<number> {
  const freshTab = await page.context().newPage();
  await freshTab.goto(new URL(page.url()).pathname);
  const credits = await readMapCredits(freshTab);
  await freshTab.close();
  return credits;
}

test("a company no connection has worked at gets a live second hop, drawn as a dashed 2-hop path", async ({
  page,
}) => {
  test.setTimeout(150_000);
  await signIn(page, uniqueEmail("hop"));
  await mapOwnNetwork(page);
  const creditsBefore = await readSavedMapCredits(page);

  await searchFor(page, "Figma");

  const hop = page.getByTestId("second-hop");
  await expect(hop).toHaveAttribute("data-state", "running");
  await expect(page.getByTestId("no-path")).toContainText("Figma");
  const picks = page.getByTestId("second-hop-pick");
  await expect(picks).toHaveCount(3);
  await expect(picks.first()).toContainText("Collabed on");
  await expect(page.getByTestId("run-stage")).toContainText(
    "Checking who Kaibo H. knows at Figma",
  );
  await expect(page.getByTestId("run-time")).toHaveText(/^\d:\d\d$/);
  await expect
    .poll(() => readNumber(page.getByTestId("run-credits")))
    .toBeGreaterThan(0);

  await expect(page.getByTestId("search-result")).toHaveAttribute(
    "data-outcome",
    "second_hop",
    { timeout: RUN_TIMEOUT },
  );
  const card = pathCards(page).first();
  await expect(card).toHaveAttribute("data-hop", "2");
  await expect(card.getByTestId("path-via")).toHaveText("Kaibo H.");
  await expect(card.getByTestId("path-person")).toHaveText("Lee R.");
  await expect(card.getByTestId("path-why")).toContainText("Figma");
  await expect(card.getByTestId("path-source").first()).toHaveAttribute(
    "href",
    /^https:\/\//,
  );

  await expect(page.getByTestId("ask-to")).toHaveText("Kaibo H.");
  await expect(page.getByTestId("ask-body")).toHaveValue(/Hi Kaibo/);
  await expect(page.getByTestId("ask-body")).toHaveValue(/Lee R\./);

  const lee = personNode(page, "Lee R.");
  await expect(lee).toHaveAttribute("data-lit", "true");
  await expect(lee).toHaveAttribute("data-dashed", "true");
  await expect(personNode(page, "Kaibo H.")).toHaveAttribute(
    "data-lit",
    "true",
  );
  const hopLink = page.locator('[data-kind="hop-link"][data-lit="true"]');
  await expect(hopLink).toHaveCount(1);
  await expect(hopLink).toHaveAttribute("data-dashed", "true");
  await expect(page.getByTestId("map-node-person")).toHaveCount(16);
  expect(await readMapCredits(page)).toBeGreaterThan(creditsBefore);
});

test("a second hop that finds no one says what it cost and hands off to Grow your network", async ({
  page,
}) => {
  test.setTimeout(150_000);
  await signIn(page, uniqueEmail("hop-empty"));
  await mapOwnNetwork(page);

  await searchFor(page, "Nowhere Corp");

  const hop = page.getByTestId("second-hop");
  await expect(hop).toHaveAttribute("data-state", "running");
  await expect(hop).toHaveAttribute("data-state", "empty", {
    timeout: RUN_TIMEOUT,
  });
  await expect(hop).toContainText("No one they know is at Nowhere Corp");
  await expect(hop).toContainText("2 credits used");
  await expect(page.getByTestId("grow-network")).toBeVisible();
  await expect(page.getByTestId("grow-suggestion")).toHaveCount(3, {
    timeout: RUN_TIMEOUT,
  });
  await expect(pathCards(page)).toHaveCount(0);

  const creditsAfter = await readSavedMapCredits(page);
  await page.reload();
  await expect(page.getByTestId("second-hop")).toHaveAttribute(
    "data-state",
    "empty",
  );
  await expect(page.getByTestId("grow-suggestion")).toHaveCount(3);
  expect(await readMapCredits(page)).toBe(creditsAfter);
});

test("when the Grow research cannot start, the panel still suggests from the map", async ({
  page,
}) => {
  test.setTimeout(150_000);
  await signIn(page, uniqueEmail("hop-no-grow"));
  await mapOwnNetwork(page);
  const creditsBefore = await readSavedMapCredits(page);
  await page.route(/\/api\/trpc\/[^?]*grow\.start/, (route) => route.abort());

  await searchFor(page, "Nowhere Studio");

  await expect(page.getByTestId("second-hop")).toHaveAttribute(
    "data-state",
    "empty",
    { timeout: RUN_TIMEOUT },
  );
  const grow = page.getByTestId("grow-network");
  await expect(grow).toHaveAttribute("data-source", "map");
  await expect(page.getByTestId("grow-suggestion")).toHaveCount(3);
  await expect(page.getByTestId("grow-note")).toContainText(
    "from your own map",
  );
  await expect(page.getByTestId("grow-action").first()).toContainText(
    "who they know at Nowhere Studio",
  );

  await expect.poll(() => readMapCredits(page)).toBe(creditsBefore + 2);
});

test("the shared demo map runs no second hop and says why", async ({
  page,
}) => {
  await signIn(page, uniqueEmail("hop-demo"));
  await openDemoMap(page);

  await searchFor(page, "Figma");

  const hop = page.getByTestId("second-hop");
  await expect(hop).toHaveAttribute("data-state", "skipped");
  await expect(hop).toHaveAttribute("data-skip-reason", "demo_map");
  await expect(hop).toContainText("shared demo map");
  await expect(page.getByTestId("grow-network")).toHaveAttribute(
    "data-source",
    "map",
  );
  await expect(page.getByTestId("grow-suggestion").first()).toBeVisible();
});
