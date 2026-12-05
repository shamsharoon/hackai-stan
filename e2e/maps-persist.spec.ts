import { expect, test, type Page } from "@playwright/test";

import { openDemoMap, readSignInLink, signIn, uniqueEmail } from "./helpers";

// What a person would recognise the map by: its name and who is on it.
async function describeMap(page: Page): Promise<string[]> {
  await expect(page.getByTestId("network-map")).toBeVisible();
  const name = await page.getByTestId("map-name").textContent();
  const people = await page
    .getByTestId("map-node-person")
    .evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute("data-person-id") ?? ""),
    );
  return [name ?? "", ...people.sort()];
}

test("the saved map is the same after a refresh and after signing in again", async ({
  page,
}) => {
  const email = uniqueEmail("persist");
  await signIn(page, email);
  const firstLink = await readSignInLink(email);
  await openDemoMap(page);
  const mapUrl = page.url();

  const saved = await describeMap(page);
  expect(saved.length).toBeGreaterThan(10);

  await page.reload();
  expect(await describeMap(page)).toEqual(saved);

  await page.goto("/settings");
  await page.getByTestId("sign-out").click();
  await expect(page.getByTestId("signin-email")).toBeVisible();

  // Signed out, the map is not shown.
  await page.goto(mapUrl);
  await expect(page.getByTestId("signin-email")).toBeVisible();

  // The same person signs in again, with a new link.
  await page.getByTestId("signin-email").fill(email);
  await page.getByTestId("signin-submit").click();
  await expect(page.getByTestId("signin-sent")).toBeVisible();
  let secondLink = firstLink;
  await expect
    .poll(async () => {
      secondLink = await readSignInLink(email);
      return secondLink;
    })
    .not.toBe(firstLink);
  await page.goto(secondLink);

  await page.goto(mapUrl);
  expect(await describeMap(page)).toEqual(saved);
});
