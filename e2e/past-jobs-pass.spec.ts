import { expect, test } from "@playwright/test";

import { signIn, uniqueEmail } from "./helpers";
import { addLink, personNode, startMap, waitForMap } from "./mapping-helpers";

test("after the map is ready, a follow-up pass adds past employers", async ({
  page,
}) => {
  await signIn(page, uniqueEmail("pastjobs"));
  await page.goto("/maps/new");
  await addLink(page, "https://github.com/example-creator");
  await startMap(page);
  await waitForMap(page);

  const pastJobEdges = page.locator(
    '[data-testid="map-edge"][data-edge-kind="BEFORE"]',
  );
  const indicator = page.getByTestId("past-jobs-indicator");
  await expect(indicator).toHaveText("Adding past jobs");
  await expect(pastJobEdges).toHaveCount(0);
  await expect(
    page.locator('[data-testid="map-edge"][data-edge-kind="NOW"]').first(),
  ).toBeAttached();

  await expect(indicator).toBeHidden({ timeout: 40_000 });
  await expect(pastJobEdges.first()).toBeAttached();
  await expect(pastJobEdges.first()).toHaveAttribute("data-dashed", "true");
  expect(await pastJobEdges.count()).toBeGreaterThan(3);
  await expect(page.getByTestId("map-node-person")).toHaveCount(15);

  await personNode(page, "Vincent W.").getByRole("button").click();

  const detail = page.getByTestId("person-detail");
  await expect(detail.getByTestId("person-name")).toHaveText("Vincent W.");
  const pastJob = detail
    .getByTestId("person-affiliation")
    .and(page.locator('[data-kind="BEFORE"]'));
  await expect(pastJob).toHaveCount(1);
  await expect(pastJob).toContainText("Fidelity");
  await expect(
    pastJob.getByTestId("person-affiliation-source"),
  ).toHaveAttribute("href", /^https:\/\//);
});
