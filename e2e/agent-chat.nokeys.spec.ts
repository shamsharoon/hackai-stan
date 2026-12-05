import { expect, test } from "@playwright/test";

import { signIn, uniqueEmail } from "./helpers";

// A real conversation needs a model key, and no test server has one. These
// tests cover what holds without it: the page's not-connected state, and that
// the agent's route refuses anyone who is not signed in.

const FIRST_MESSAGE = { message: "Who can connect me with someone at RBC?" };

test("with no model key the Ask page says the model is not connected", async ({
  page,
}) => {
  await signIn(page, uniqueEmail("agent-nokeys"));

  await page.getByRole("link", { name: "Ask", exact: true }).click();

  await expect(page).toHaveURL(/\/agent$/);
  await expect(page.getByTestId("agent-model-status")).toContainText(
    "Model not connected",
  );
  await expect(page.getByTestId("agent-input")).toHaveCount(0);
});

test("a signed-out visitor is sent away from the Ask page", async ({
  page,
}) => {
  await page.goto("/agent");

  await expect(page.getByTestId("signin-email")).toBeVisible();
});

test("the agent refuses a request with no sign-in", async ({ request }) => {
  const response = await request.post("/eve/v1/session", {
    data: FIRST_MESSAGE,
  });

  expect(response.status()).toBe(401);
});

test("the agent refuses a made-up token", async ({ request }) => {
  const response = await request.post("/eve/v1/session", {
    data: FIRST_MESSAGE,
    headers: { authorization: "Bearer not-a-real-token" },
  });

  expect(response.status()).toBe(401);
});

test("session cookies alone do not open the agent", async ({ page }) => {
  await signIn(page, uniqueEmail("agent-cookies"));

  const response = await page.request.post("/eve/v1/session", {
    data: FIRST_MESSAGE,
  });

  expect(response.status()).toBe(401);
});
