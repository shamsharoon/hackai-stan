import { expect, test } from "@playwright/test";

import { openDemoMap, signIn, uniqueEmail } from "./helpers";
import { pathCards, searchFor } from "./search-helpers";

test("each goal searches a different kind of target and words the ask differently", async ({
  page,
}) => {
  await signIn(page, uniqueEmail("goals"));
  await openDemoMap(page);

  const hint = page.getByTestId("goal-hint");
  const subject = page.getByTestId("ask-subject");
  const body = page.getByTestId("ask-body");

  // Partner is the goal to start with: a brand.
  await expect(page.getByTestId("goal-partner")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(hint).toHaveText("A brand to partner with");
  await searchFor(page, "Notion");
  await expect(pathCards(page).first()).toContainText("Priya Raman");
  await expect(body).toHaveValue(/partnership/i);
  const partnerSubject = await subject.inputValue();

  // Promote: a bigger creator, reached through someone who worked with them.
  await page.getByTestId("search-input").fill("");
  await page.getByTestId("goal-promote").click();
  await expect(hint).toHaveText("A bigger creator in your niche");
  await searchFor(page, "Maya Okafor");
  await expect(pathCards(page).first()).toContainText("Farah Qureshi");
  await expect(pathCards(page).first().getByTestId("path-why")).toContainText(
    "collabed with Maya Okafor",
  );
  await expect(body).toHaveValue(/introducing me to Maya Okafor/);
  await expect(body).toHaveValue(/share/i);
  const promoteSubject = await subject.inputValue();

  // Retail: a local shop, reached through someone who works there.
  await page.getByTestId("search-input").fill("");
  await page.getByTestId("goal-retail").click();
  await expect(hint).toHaveText("A local shop to stock your product");
  await searchFor(page, "Juniper Goods");
  await expect(pathCards(page).first()).toContainText("Owen Bradley");
  await expect(body).toHaveValue(/stock/i);
  const retailSubject = await subject.inputValue();

  expect(new Set([partnerSubject, promoteSubject, retailSubject]).size).toBe(3);
});

test("changing the goal with a query typed searches again with the new wording", async ({
  page,
}) => {
  await signIn(page, uniqueEmail("goals-switch"));
  await openDemoMap(page);
  await searchFor(page, "Notion");

  const body = page.getByTestId("ask-body");
  await expect(body).toHaveValue(/partnership/i);

  await page.getByTestId("goal-retail").click();

  await expect(page.getByTestId("goal-retail")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(body).toHaveValue(/stock/i);
  await expect(body).not.toHaveValue(/partnership/i);
  await expect(pathCards(page).first()).toContainText("Priya Raman");
  await expect(page).toHaveURL(/goal=retail/);
});

test("each goal offers example searches from the map that find a path", async ({
  page,
}) => {
  await signIn(page, uniqueEmail("goals-examples"));
  await openDemoMap(page);

  const examples = page.getByTestId("example-search");
  await expect(examples.filter({ hasText: "Shopify" })).toBeVisible();

  await page.getByTestId("goal-promote").click();
  await expect(examples).toHaveText(["Maya Okafor"]);

  await page.getByTestId("goal-retail").click();
  await examples.filter({ hasText: "Juniper Goods" }).click();

  await expect(page.getByTestId("search-input")).toHaveValue("Juniper Goods");
  await expect(pathCards(page).first()).toContainText("Owen Bradley");
});
