import { expect, test } from "@playwright/test";

import { openDemoMap, signIn, uniqueEmail } from "./helpers";
import {
  entityOnMap,
  pathCards,
  pathNames,
  personOnMap,
  searchFor,
} from "./search-helpers";

test("a company only in people's past jobs finds them and says they worked there before", async ({
  page,
}) => {
  await signIn(page, uniqueEmail("past"));
  await openDemoMap(page);
  await searchFor(page, "RBC");

  expect(await pathNames(page)).toEqual([
    "Tobias Lindqvist",
    "Julian C.",
    "Kaibo H.",
  ]);

  const cards = pathCards(page);
  for (const index of [0, 1, 2]) {
    const card = cards.nth(index);
    await expect(card.getByTestId("path-why")).toContainText(
      "Worked at RBC before",
    );
    await expect(card.getByTestId("path-target")).toHaveText("RBC · before");
    await expect(card.getByTestId("path-source").first()).toHaveAttribute(
      "href",
      /^https?:\/\//,
    );
  }

  // The lit line to a past job is dashed.
  await expect(personOnMap(page, "Tobias Lindqvist")).toHaveAttribute(
    "data-lit",
    "true",
  );
  const rbcKey = await entityOnMap(page, "RBC").getAttribute("data-entity-key");
  const litEdge = page.locator(
    `[data-testid="map-edge"][data-lit="true"][data-rank="0"][data-entity-key="${rbcKey ?? ""}"]`,
  );
  await expect(litEdge).toHaveAttribute("data-edge-kind", "BEFORE");
  await expect(litEdge).not.toHaveCSS("stroke-dasharray", "none");

  // The ask speaks of the job in the past tense.
  await expect(page.getByTestId("ask-body")).toHaveValue(/worked at RBC/);
});
