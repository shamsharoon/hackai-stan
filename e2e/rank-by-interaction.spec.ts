import { expect, test } from "@playwright/test";

import { openDemoMap, signIn, uniqueEmail } from "./helpers";
import { pathCards, pathNames, searchFor } from "./search-helpers";

test("a buyer ranks first and a one-time liker last, and the reasons say so", async ({
  page,
}) => {
  await signIn(page, uniqueEmail("interaction"));
  await openDemoMap(page);
  await searchFor(page, "Shopify");

  await expect(page.getByTestId("result-summary")).toHaveText(
    "6 paths to Shopify",
  );
  const names = await pathNames(page);
  expect(names).toHaveLength(6);
  expect(names[0]).toBe("Marcus Delgado");
  expect(names[5]).toBe("Elena Voss");

  const buyer = pathCards(page).first();
  await expect(buyer.getByTestId("path-why")).toContainText(
    "Bought your program",
  );
  await expect(buyer.getByTestId("path-rank-reason")).toContainText(/buyer/i);

  // Elena works at Shopify now, like the buyer. She is last because of how
  // little she has interacted.
  const liker = pathCards(page).last();
  await expect(liker.getByTestId("path-why")).toContainText("Liked 1 post");
  await expect(liker.getByTestId("path-target")).toHaveText("Shopify · now");
  await expect(liker.getByTestId("path-rank-reason")).toContainText(
    /only liked one post/i,
  );
});
