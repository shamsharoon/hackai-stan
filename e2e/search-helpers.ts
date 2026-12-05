import { expect, type Locator, type Page } from "@playwright/test";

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

export async function pathNames(page: Page): Promise<string[]> {
  return page.getByTestId("path-person").allTextContents();
}

export function personOnMap(page: Page, name: string): Locator {
  return page.getByTestId("map-node-person").filter({ hasText: name });
}

export function entityOnMap(page: Page, name: string): Locator {
  return page.getByTestId("map-node-entity").filter({ hasText: name });
}
