import { expect, test } from "@playwright/test";

import { openDemoMap, signIn, uniqueEmail } from "./helpers";

test("with no keys the app starts and shows not-connected states", async ({
  page,
}) => {
  await signIn(page, uniqueEmail("nokeys"));

  await expect(
    page.getByRole("heading", { name: "Map your network" }),
  ).toBeVisible();
  await expect(page.getByTestId("autumn-status")).toHaveText(
    "Autumn not connected",
  );

  await page.goto("/settings");
  for (const service of ["autumn", "model"]) {
    await expect(page.getByTestId(`connection-${service}`)).toHaveText(
      "not connected",
    );
  }
  await expect(page.getByTestId("connection-supabase")).toHaveText("connected");
});

test("with no keys the seeded demo map opens with people on it", async ({
  page,
}) => {
  await signIn(page, uniqueEmail("nokeys-map"));
  await openDemoMap(page);

  await expect(page.getByTestId("map-name")).toHaveText("Demo map");
  const people = page.getByTestId("map-node-person");
  await expect(people.filter({ hasText: "Priya Raman" })).toBeVisible();
  expect(await people.count()).toBeGreaterThan(10);
});

// Last step of the runs-without-keys feature. The Search worker turns this on
// once search exists: type "Notion" on the demo map and expect a path card.
test.fixme("search the seeded demo map and see a path", async ({ page }) => {
  await signIn(page, uniqueEmail("nokeys-search"));
  await openDemoMap(page);
});
