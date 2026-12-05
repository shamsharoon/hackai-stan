import { expect, test } from "@playwright/test";

import { signIn, uniqueEmail } from "./helpers";
import {
  loadAudienceFile,
  newMember,
  personNode,
  readCredits,
  startMap,
  waitForMap,
} from "./mapping-helpers";

test("loading the Stan audience file puts buyers, commenters and likers on the map", async ({
  page,
}) => {
  await signIn(page, uniqueEmail("audience"));
  await page.goto("/maps/new");

  await page
    .getByTestId("new-map-file")
    .setInputFiles("data/demo-audience.csv");
  const loaded = page.getByTestId("new-map-audience");
  await expect(loaded).toContainText("demo-audience.csv");
  await expect(page.getByTestId("new-map-audience-counts")).toHaveText(
    "14 people · 7 buyers · 9 commenters · 8 likers",
  );

  await startMap(page);
  await waitForMap(page);

  const priya = personNode(page, "Priya Raman");
  await expect(priya.getByLabel("Bought")).toBeVisible();
  await expect(priya.getByLabel("Commented")).toBeVisible();
  await expect(priya.getByLabel("Liked")).toBeVisible();

  const elena = personNode(page, "Elena Voss");
  await expect(elena.getByLabel("Liked")).toBeVisible();
  await expect(elena.getByLabel("Bought")).toHaveCount(0);

  const tobias = personNode(page, "Tobias Lindqvist");
  await expect(tobias.getByLabel("Commented")).toBeVisible();
  await expect(tobias.getByLabel("Liked")).toHaveCount(0);

  await expect(page.getByTestId("map-node-person")).toHaveCount(14);
});

test("the audience is on the map from the first second, and keeps what each person did once research ends", async ({
  page,
}) => {
  await signIn(page, uniqueEmail("audience-first"));
  await page.goto("/maps/new");
  await loadAudienceFile(page, "buyers.csv", [
    newMember("Ada Buyer"),
    newMember("Cy Liker", { likes: 20 }),
  ]);

  await startMap(page);

  await expect(page.getByTestId("map-progress")).toBeVisible();
  await expect(page.getByTestId("progress-people")).toHaveText("2");
  await expect(page.getByTestId("progress-newest")).toContainText("Ada Buyer");
  await expect(page.getByTestId("progress-newest")).toContainText("Cy Liker");

  await waitForMap(page);
  const ada = personNode(page, "Ada Buyer");
  await expect(ada.getByLabel("Bought")).toBeVisible();
  await expect(ada).not.toContainText("cached");
  const cy = personNode(page, "Cy Liker");
  await expect(cy.getByLabel("Liked")).toBeVisible();
  await expect(cy.getByLabel("Bought")).toHaveCount(0);
});

test("the seeded demo audience can be used instead of a file, and maps at once for no credits", async ({
  page,
}) => {
  await signIn(page, uniqueEmail("audience-demo"));
  await page.goto("/maps/new");
  await expect(page.getByTestId("new-map-submit")).toBeDisabled();

  await page.getByTestId("new-map-demo-audience").click();

  await expect(page.getByTestId("new-map-audience")).toContainText(
    "Demo audience",
  );
  await expect(page.getByTestId("new-map-audience-counts")).toContainText(
    "14 people",
  );
  await expect(page.getByTestId("new-map-submit")).toBeEnabled();

  const mapId = await startMap(page);

  await expect(page.getByTestId("map-status")).toHaveAttribute(
    "data-status",
    "READY",
  );
  await expect(page.getByTestId("map-progress")).toHaveCount(0);
  const people = page.getByTestId("map-node-person");
  await expect(people).toHaveCount(14);
  await expect(people.filter({ hasText: "cached" })).toHaveCount(14);
  await expect(
    personNode(page, "Priya Raman").getByLabel("Bought"),
  ).toBeVisible();

  await page.goto("/maps/new");
  expect(await readCredits(page, mapId)).toBe(0);
});

test("a bad row in the file is named, and nothing is loaded", async ({
  page,
}) => {
  await signIn(page, uniqueEmail("audience-bad"));
  await page.goto("/maps/new");

  await page.getByTestId("new-map-file").setInputFiles({
    name: "broken.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "name,email,comments_count\nAda Buyer,ada@example.com,3\nBen,ben@example.com,lots",
    ),
  });

  await expect(page.getByTestId("new-map-audience-error")).toContainText(
    "Row 3",
  );
  await expect(page.getByTestId("new-map-audience")).toHaveCount(0);
  await expect(page.getByTestId("new-map-submit")).toBeDisabled();
});
