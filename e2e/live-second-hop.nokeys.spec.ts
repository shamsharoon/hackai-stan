import { expect, test } from "@playwright/test";

import { openDemoMap, signIn, uniqueEmail } from "./helpers";
import { searchFor } from "./search-helpers";

test("with no Autumn key, a search with no path says so and suggests from the map", async ({
  page,
}) => {
  await signIn(page, uniqueEmail("hop-nokeys"));
  await openDemoMap(page);

  await searchFor(page, "Figma");

  const hop = page.getByTestId("second-hop");
  await expect(hop).toHaveAttribute("data-state", "skipped");
  await expect(hop).toContainText("Autumn not connected");

  const grow = page.getByTestId("grow-network");
  await expect(grow).toHaveAttribute("data-source", "map");
  const suggestions = page.getByTestId("grow-suggestion");
  await expect(suggestions).toHaveCount(3);
  await expect(suggestions.first()).toHaveAttribute("data-origin", "map");
  await expect(suggestions.first().getByTestId("grow-draft")).not.toHaveValue(
    "",
  );
});
