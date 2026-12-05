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

test("with no keys a search of the seeded demo map finds a path and drafts the ask", async ({
  page,
}) => {
  await signIn(page, uniqueEmail("nokeys-search"));
  await openDemoMap(page);

  await page.getByTestId("search-input").fill("Notion");
  await page.getByTestId("search-input").press("Enter");

  const topCard = page.getByTestId("path-card").first();
  await expect(topCard.getByTestId("path-person")).toHaveText("Priya Raman");
  await expect(topCard.getByTestId("path-why")).toContainText("now at Notion");
  await expect(
    page.getByTestId("map-node-person").filter({ hasText: "Priya Raman" }),
  ).toHaveAttribute("data-lit", "true");

  // With no model the ask is the template, shown as it is.
  await expect(page.getByTestId("ask-body")).toHaveValue(/Hi Priya/);
  await expect(page.getByTestId("ask")).toHaveAttribute(
    "data-origin",
    "template",
  );
});
