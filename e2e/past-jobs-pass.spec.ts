import { expect, test } from "@playwright/test";

import { signIn, uniqueEmail } from "./helpers";
import { addLink, startMap, waitForMap } from "./mapping-helpers";

test("after the map is ready, a follow-up pass adds past employers", async ({
  page,
}) => {
  await signIn(page, uniqueEmail("pastjobs"));
  await page.goto("/maps/new");
  await addLink(page, "https://github.com/example-creator");
  await startMap(page);
  await waitForMap(page);

  // The map is usable while the pass runs, and has no past jobs yet.
  const pastJobEdges = page.locator(
    '[data-testid="map-edge"][data-edge-kind="BEFORE"]',
  );
  const indicator = page.getByTestId("past-jobs-indicator");
  await expect(indicator).toHaveText("Adding past jobs");
  await expect(pastJobEdges).toHaveCount(0);
  await expect(
    page.locator('[data-testid="map-edge"][data-edge-kind="NOW"]').first(),
  ).toBeAttached();

  // When it ends the note goes away and the past jobs are drawn, dashed.
  await expect(indicator).toBeHidden({ timeout: 40_000 });
  await expect(pastJobEdges.first()).toBeAttached();
  await expect(pastJobEdges.first()).toHaveAttribute("data-dashed", "true");
  expect(await pastJobEdges.count()).toBeGreaterThan(3);
  await expect(page.getByTestId("map-node-person")).toHaveCount(15);
});
