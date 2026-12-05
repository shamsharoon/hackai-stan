import { expect, test } from "@playwright/test";

import { openDemoMap, signIn, uniqueEmail } from "./helpers";
import { pathCards, pathNames, personOnMap, searchFor } from "./search-helpers";

test("a company two connections share shows both paths, ranked, each with a reason", async ({
  page,
}) => {
  await signIn(page, uniqueEmail("ranked"));
  await openDemoMap(page);
  await searchFor(page, "Notion");

  await expect(page.getByTestId("result-summary")).toHaveText(
    "2 paths to Notion",
  );
  expect(await pathNames(page)).toEqual(["Priya Raman", "Jonathan M."]);

  const cards = pathCards(page);
  await expect(cards.nth(0)).toHaveAttribute("data-position", "1");
  await expect(cards.nth(1)).toHaveAttribute("data-position", "2");
  // The closer tie is first, and each card says why it sits where it does.
  await expect(cards.nth(0).getByTestId("path-rank-reason")).toContainText(
    /closest tie/i,
  );
  await expect(cards.nth(0).getByTestId("path-rank-reason")).toContainText(
    /buyer/i,
  );
  await expect(cards.nth(1).getByTestId("path-rank-reason")).toContainText(
    /works there now, but/i,
  );

  // Both paths are lit, the top one strongest.
  await expect(personOnMap(page, "Priya Raman")).toHaveAttribute(
    "data-rank",
    "0",
  );
  await expect(personOnMap(page, "Jonathan M.")).toHaveAttribute(
    "data-lit",
    "true",
  );
});

test("clicking a lower path focuses it on the map and switches the ask to that person", async ({
  page,
}) => {
  await signIn(page, uniqueEmail("ranked-pick"));
  await openDemoMap(page);
  await searchFor(page, "Notion");
  await expect(page.getByTestId("ask-to")).toHaveText("Priya Raman");

  const second = pathCards(page).nth(1);
  await second.getByTestId("path-pick").click();

  await expect(second).toHaveAttribute("data-active", "true");
  await expect(personOnMap(page, "Jonathan M.")).toHaveAttribute(
    "data-rank",
    "0",
  );
  await expect(page.getByTestId("ask-to")).toHaveText("Jonathan M.");
  await expect(page.getByTestId("ask-body")).toHaveValue(/Hi Jonathan/);
  await expect(page.getByTestId("ask-body")).toHaveValue(/Notion/);

  // The cards keep their rank order.
  expect(await pathNames(page)).toEqual(["Priya Raman", "Jonathan M."]);
});
