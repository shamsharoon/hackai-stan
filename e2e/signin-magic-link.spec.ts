import { expect, test } from "@playwright/test";

import { readSignInLink, signIn, uniqueEmail } from "./helpers";

test("a visitor signs in with a magic link and lands on Map your network", async ({
  page,
}) => {
  const email = uniqueEmail("signin");

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Warm Path" })).toBeVisible();

  await page.getByTestId("signin-email").fill(email);
  await page.getByTestId("signin-submit").click();
  await expect(page.getByTestId("signin-sent")).toContainText(
    "Check your email",
  );

  const link = await readSignInLink(email);
  await page.goto(link);

  await expect(page).toHaveURL(/\/maps\/new$/);
  await expect(
    page.getByRole("heading", { name: "Map your network" }),
  ).toBeVisible();
});

test("a magic link works once", async ({ page, browser }) => {
  const email = uniqueEmail("once");
  await signIn(page, email);
  await expect(page).toHaveURL(/\/maps\/new$/);

  const link = await readSignInLink(email);
  const secondContext = await browser.newContext();
  const secondPage = await secondContext.newPage();
  await secondPage.goto(link);

  await expect(secondPage.getByTestId("signin-link-error")).toBeVisible();
  await expect(secondPage.getByTestId("signin-email")).toBeVisible();
  await secondContext.close();
});

test("a signed-in visitor who opens / goes straight to the app", async ({
  page,
}) => {
  await signIn(page, uniqueEmail("return"));
  await expect(page).toHaveURL(/\/maps\/new$/);

  await page.goto("/");
  await expect(page).toHaveURL(/\/maps\/new$/);
});

test("a signed-out visitor is sent to the sign-in page", async ({ page }) => {
  await page.goto("/maps/new");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByTestId("signin-email")).toBeVisible();

  await page.goto("/settings");
  await expect(page).toHaveURL(/\/$/);

  await page.goto("/maps/demo-map");
  await expect(page).toHaveURL(/\/$/);
});

test("signing out ends the session", async ({ page }) => {
  const email = uniqueEmail("signout");
  await signIn(page, email);

  await page.goto("/settings");
  await expect(page.getByTestId("viewer-email")).toHaveText(email);
  await page.getByTestId("sign-out").click();
  await expect(page.getByTestId("signin-email")).toBeVisible();

  await page.goto("/maps/new");
  await expect(page).toHaveURL(/\/$/);
});
