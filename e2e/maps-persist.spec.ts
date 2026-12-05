import { expect, test } from "@playwright/test";

import { signIn, uniqueEmail } from "./helpers";
import {
  loadAudienceFile,
  mapLink,
  newMember,
  personNode,
  startMap,
  waitForMap,
} from "./mapping-helpers";

test("a saved map is still there after a refresh and a new sign-in", async ({
  page,
}) => {
  const email = uniqueEmail("persist");
  await signIn(page, email);
  await page.goto("/maps/new");
  await loadAudienceFile(page, "my-network.csv", [
    newMember("Ada Buyer"),
    newMember("Ben Commenter", { comments: 6 }),
  ]);
  const mapId = await startMap(page);
  await waitForMap(page);
  await expect(page.getByTestId("map-node-person")).toHaveCount(2);

  await page.reload();
  await expect(page.getByTestId("map-name")).toHaveText("my-network.csv");
  await expect(personNode(page, "Ada Buyer")).toBeVisible();
  await expect(page.getByTestId("map-node-person")).toHaveCount(2);

  await page.goto("/settings");
  await page.getByTestId("sign-out").click();
  await expect(page.getByTestId("signin-email")).toBeVisible();
  await page.goto(`/maps/${mapId}`);
  await expect(page).toHaveURL(/\/$/);

  await signIn(page, email);
  await page.goto("/maps/new");
  await expect(mapLink(page, mapId)).toContainText("my-network.csv");
  await expect(mapLink(page, mapId)).toContainText("2 people");

  await mapLink(page, mapId).click();
  await expect(page.getByTestId("map-name")).toHaveText("my-network.csv");
  await expect(
    personNode(page, "Ada Buyer").getByLabel("Bought"),
  ).toBeVisible();
  await expect(
    personNode(page, "Ben Commenter").getByLabel("Commented"),
  ).toBeVisible();
});

test("another user cannot open or see the map", async ({ page, browser }) => {
  await signIn(page, uniqueEmail("persist-owner"));
  await page.goto("/maps/new");
  await loadAudienceFile(page, "private-network.csv", [newMember("Ada Buyer")]);
  const mapId = await startMap(page);

  const otherContext = await browser.newContext();
  const otherPage = await otherContext.newPage();
  await signIn(otherPage, uniqueEmail("persist-other"));
  await otherPage.goto("/maps/new");
  await expect(otherPage.getByTestId("map-list")).toBeVisible();
  await expect(mapLink(otherPage, mapId)).toHaveCount(0);
  const response = await otherPage.goto(`/maps/${mapId}`);
  expect(response?.status()).toBe(404);
  await otherContext.close();
});
