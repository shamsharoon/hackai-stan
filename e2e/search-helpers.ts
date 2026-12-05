import { expect, type Locator, type Page } from "@playwright/test";

// Helpers for the search specs. They drive the map page the way a person
// does: type in the search box, press Enter, read the cards.

// Types a query, presses Enter and waits until that search has come back.
export async function searchFor(page: Page, query: string): Promise<void> {
  const workbench = page.getByTestId("map-workbench");
  const searchBefore = (await workbench.getAttribute("data-search-id")) ?? "";

  await page.getByTestId("search-input").fill(query);
  await page.getByTestId("search-input").press("Enter");

  await expect(workbench).not.toHaveAttribute("data-search-id", searchBefore);
}

export function pathCards(page: Page): Locator {
  return page.getByTestId("path-card");
}

// The people on the path cards, top card first.
export async function pathNames(page: Page): Promise<string[]> {
  return page.getByTestId("path-person").allTextContents();
}

export function personOnMap(page: Page, name: string): Locator {
  return page.getByTestId("map-node-person").filter({ hasText: name });
}

export function entityOnMap(page: Page, name: string): Locator {
  return page.getByTestId("map-node-entity").filter({ hasText: name });
}
