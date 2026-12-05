import { expect, test } from "@playwright/test";

import { openDemoMap, signIn, uniqueEmail } from "./helpers";
import {
  addLink,
  loadAudienceFile,
  mapLink,
  newMember,
  startMap,
  waitForMap,
} from "./mapping-helpers";

test("deleting a map removes it from the list, and it no longer opens", async ({
  page,
}) => {
  await signIn(page, uniqueEmail("delete"));
  await page.goto("/maps/new");
  await loadAudienceFile(page, "to-delete.csv", [newMember("Ada Buyer")]);
  const mapId = await startMap(page);
  await waitForMap(page);

  await page.goto("/maps/new");
  await expect(mapLink(page, mapId)).toBeVisible();
  await mapLink(page, mapId).click();

  await page.getByTestId("delete-map").click();
  const dialog = page.getByTestId("delete-map-dialog");
  await expect(dialog).toContainText("to-delete.csv");

  // Cancel keeps the map.
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId("map-name")).toHaveText("to-delete.csv");

  await page.getByTestId("delete-map").click();
  await page.getByTestId("delete-map-confirm").click();

  await expect(page).toHaveURL(/\/maps\/new$/);
  await expect(page.getByTestId("map-list")).toBeVisible();
  await expect(mapLink(page, mapId)).toHaveCount(0);

  const gone = await page.goto(`/maps/${mapId}`);
  expect(gone?.status()).toBe(404);
});

test("a map can be deleted while it is still being mapped", async ({
  page,
}) => {
  await signIn(page, uniqueEmail("delete-mid"));
  await page.goto("/maps/new");
  await addLink(page, "https://github.com/example-creator");
  const mapId = await startMap(page);
  await expect(page.getByTestId("map-progress")).toBeVisible();

  await page.getByTestId("delete-map").click();
  await page.getByTestId("delete-map-confirm").click();

  await expect(page).toHaveURL(/\/maps\/new$/);
  await expect(mapLink(page, mapId)).toHaveCount(0);
});

test("the demo map cannot be deleted", async ({ page }) => {
  await signIn(page, uniqueEmail("delete-demo"));
  await openDemoMap(page);

  await expect(page.getByTestId("map-name")).toHaveText("Demo map");
  await expect(page.getByTestId("delete-map")).toHaveCount(0);
});
