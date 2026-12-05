import { expect, test } from "@playwright/test";

import { signIn, uniqueEmail } from "./helpers";
import {
  loadAudienceFile,
  newMember,
  personNode,
  readCredits,
  startMap,
  waitForMap,
  waitForPastJobs,
} from "./mapping-helpers";

// The fake charges 3 credits a person for the map and 3 more for past jobs.
const CREDITS_PER_PERSON = 6;

test("a person researched once is reused on a second map, marked cached, for no credits", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const shared = newMember("Ada Shared");

  await signIn(page, uniqueEmail("cache"));
  await page.goto("/maps/new");
  await loadAudienceFile(page, "first-network.csv", [
    shared,
    newMember("Ben First"),
  ]);
  const firstMapId = await startMap(page);
  await waitForMap(page);
  await waitForPastJobs(page);
  await expect(personNode(page, "Ada Shared")).not.toContainText("cached");

  await page.goto("/maps/new");
  await loadAudienceFile(page, "second-network.csv", [
    shared,
    newMember("Cy Second"),
  ]);
  const secondMapId = await startMap(page);

  await waitForMap(page);
  await waitForPastJobs(page);
  await expect(personNode(page, "Ada Shared")).toContainText("cached");
  await expect(personNode(page, "Cy Second")).not.toContainText("cached");
  await expect(page.getByTestId("map-node-person")).toHaveCount(2);

  await page.goto("/maps/new");
  const firstCredits = await readCredits(page, firstMapId);
  const secondCredits = await readCredits(page, secondMapId);
  expect(firstCredits - secondCredits).toBe(CREDITS_PER_PERSON);
});

test("an audience that is all cached maps at once and costs nothing", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const members = [newMember("Dee Known"), newMember("Eli Known")];

  await signIn(page, uniqueEmail("cache-all"));
  await page.goto("/maps/new");
  await loadAudienceFile(page, "first-network.csv", members);
  await startMap(page);
  await waitForMap(page);
  await waitForPastJobs(page);

  await page.goto("/maps/new");
  await loadAudienceFile(page, "same-network.csv", members);
  const secondMapId = await startMap(page);

  await expect(page.getByTestId("map-status")).toHaveAttribute(
    "data-status",
    "READY",
  );
  await expect(page.getByTestId("map-progress")).toHaveCount(0);
  await expect(personNode(page, "Dee Known")).toContainText("cached");
  await expect(personNode(page, "Eli Known")).toContainText("cached");

  await page.goto("/maps/new");
  expect(await readCredits(page, secondMapId)).toBe(0);
});
