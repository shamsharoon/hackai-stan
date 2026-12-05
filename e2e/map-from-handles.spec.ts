import { expect, test } from "@playwright/test";

import { signIn, uniqueEmail } from "./helpers";
import {
  addLink,
  readCredits,
  readNumber,
  startMap,
  waitForMap,
} from "./mapping-helpers";

const LINK = "https://github.com/example-creator";

test("pasting a public link maps the network with live progress", async ({
  page,
}) => {
  await signIn(page, uniqueEmail("handles"));
  await page.goto("/maps/new");
  await expect(page.getByTestId("autumn-credits")).toContainText(
    "credits left",
  );
  await expect(page.getByTestId("new-map-submit")).toBeDisabled();

  await addLink(page, LINK);
  await expect(page.getByTestId("new-map-link")).toHaveText(
    /github\.com\/example-creator/,
  );
  await expect(page.getByTestId("new-map-cost")).toContainText("credits");

  const mapId = await startMap(page);

  // The source being read, people found so far, and credits used.
  await expect(page.getByTestId("map-progress")).toBeVisible();
  await expect(page.getByTestId("progress-message")).toContainText("Reading ");
  await expect
    .poll(() => readNumber(page.getByTestId("progress-researched")))
    .toBeGreaterThan(0);
  await expect
    .poll(() => readNumber(page.getByTestId("progress-credits")))
    .toBeGreaterThan(0);
  const creditsMidRun = await readNumber(page.getByTestId("progress-credits"));

  // Then the map, with real rows on it.
  await waitForMap(page);
  await expect(page.getByTestId("map-node-person")).toHaveCount(15);
  await expect(page.getByTestId("map-node-source").first()).toBeVisible();
  await expect(page.getByTestId("map-node-entity").first()).toBeVisible();

  await page.goto("/maps/new");
  expect(await readCredits(page, mapId)).toBeGreaterThan(creditsMidRun);
});

test("links can be pasted together, fixed and removed before mapping", async ({
  page,
}) => {
  await signIn(page, uniqueEmail("handles-edit"));
  await page.goto("/maps/new");

  const box = page.getByTestId("new-map-links");
  await box.fill(
    "instagram.com/example, https://www.youtube.com/@example\nnot a link",
  );
  await box.press("Enter");

  await expect(page.getByTestId("new-map-link")).toHaveText([
    /instagram\.com\/example/,
    /youtube\.com\/@example/,
  ]);
  await expect(page.getByTestId("new-map-link-error")).toContainText(
    "not a link",
  );
  await expect(box).toHaveValue("not a link");

  await page.getByRole("button", { name: /Remove instagram/ }).click();
  await expect(page.getByTestId("new-map-link")).toHaveCount(1);
  await page.getByRole("button", { name: /Remove youtube/ }).click();
  await box.fill("");
  await expect(page.getByTestId("new-map-submit")).toBeDisabled();
});

test("a reload in the middle of mapping picks up where it was", async ({
  page,
}) => {
  await signIn(page, uniqueEmail("handles-reload"));
  await page.goto("/maps/new");
  await addLink(page, LINK);
  await startMap(page);
  await expect(page.getByTestId("map-progress")).toBeVisible();

  await page.reload();

  await expect(page.getByTestId("map-progress")).toBeVisible();
  await waitForMap(page);
  await expect(page.getByTestId("map-node-person")).toHaveCount(15);
});

test("when Autumn runs out of credits mid-run, the map says why", async ({
  page,
}) => {
  await signIn(page, uniqueEmail("handles-fail"));
  await page.goto("/maps/new");
  // The fake fails a map whose link has "autumn-fails" in it.
  await addLink(page, "https://github.com/autumn-fails");
  await startMap(page);
  await expect(page.getByTestId("map-progress")).toBeVisible();

  await expect(page.getByTestId("map-status")).toHaveAttribute(
    "data-status",
    "FAILED",
    { timeout: 30_000 },
  );
  await expect(page.getByTestId("map-progress")).toBeHidden();
  await expect(page.getByTestId("map-failure")).toContainText(
    "Mapping failed.",
  );
  await expect(page.getByTestId("map-failure")).toContainText("credits");
  await expect(page.getByTestId("delete-map")).toBeVisible();
});
