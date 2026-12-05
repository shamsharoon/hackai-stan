import { expect, test, type Locator } from "@playwright/test";

import { openDemoMap, signIn, uniqueEmail } from "./helpers";
import { entityOnMap, personOnMap } from "./search-helpers";

async function leftEdge(node: Locator): Promise<number> {
  const box = await node.boundingBox();
  if (box === null) {
    throw new Error("the node is not on screen");
  }
  return box.x;
}

test("the saved map shows sources, people and companies, left to right", async ({
  page,
}) => {
  await signIn(page, uniqueEmail("map-view"));
  await openDemoMap(page);

  const source = page
    .getByTestId("map-node-source")
    .filter({ hasText: "Devpost" });
  const person = personOnMap(page, "Vincent W.");
  const company = entityOnMap(page, "Shopify");
  await expect(source).toBeVisible();
  await expect(person).toBeVisible();
  await expect(company).toBeVisible();

  const sourceX = await leftEdge(source);
  const personX = await leftEdge(person);
  const companyX = await leftEdge(company);
  expect(sourceX).toBeLessThan(personX);
  expect(personX).toBeLessThan(companyX);

  await expect(page.getByTestId("map-people-count")).toHaveText(/^\d+ people$/);
  await expect(page.getByTestId("map-credits")).toHaveText(/credits? used$/);
});

test("a current job draws solid and a past job draws dashed", async ({
  page,
}) => {
  await signIn(page, uniqueEmail("map-lines"));
  await openDemoMap(page);

  const edges = page.getByTestId("map-edge");
  const currentJob = edges.and(page.locator('[data-edge-kind="NOW"]')).first();
  const pastJob = edges.and(page.locator('[data-edge-kind="BEFORE"]')).first();

  await expect(currentJob).toHaveCSS("stroke-dasharray", "none");
  await expect(pastJob).not.toHaveCSS("stroke-dasharray", "none");
});

test("a company several people share shows how many", async ({ page }) => {
  await signIn(page, uniqueEmail("map-count"));
  await openDemoMap(page);

  await expect(entityOnMap(page, "Shopify")).toContainText("×6");
  await expect(entityOnMap(page, "RBC")).toContainText("×3");
});

test("clicking a person shows how you know them and a source for each job", async ({
  page,
}) => {
  await signIn(page, uniqueEmail("map-person"));
  await openDemoMap(page);

  await personOnMap(page, "Tobias Lindqvist").getByRole("button").click();

  const detail = page.getByTestId("person-detail");
  await expect(detail.getByTestId("person-name")).toHaveText(
    "Tobias Lindqvist",
  );
  await expect(detail.getByTestId("person-role")).toHaveText(
    "Product Designer",
  );
  await expect(detail.getByTestId("person-ties")).toContainText(
    "Commented 11 times",
  );

  const pastJob = detail
    .getByTestId("person-affiliation")
    .filter({ hasText: "RBC" });
  await expect(pastJob).toContainText("before");
  const source = pastJob.getByTestId("person-affiliation-source");
  await expect(source).toHaveAttribute("href", /^https?:\/\//);
  await expect(source).toHaveAttribute("target", "_blank");

  await expect(detail.getByTestId("person-profile").first()).toHaveAttribute(
    "href",
    /^https?:\/\//,
  );

  await detail.getByTestId("person-close").click();
  await expect(detail).toBeHidden();
});
