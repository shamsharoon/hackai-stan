import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

import { expect, test, type Page } from "@playwright/test";

// Each test signs in as its own user, so tests never share maps or sessions.
export function uniqueEmail(label = "user"): string {
  return `${label}-${randomBytes(6).toString("hex")}@example.com`;
}

// The log of the app copy this test runs against (see playwright.config.ts).
function serverLogPath(): string {
  return path.join(".logs", `e2e-${test.info().project.name}.log`);
}

async function findSignInLink(email: string): Promise<string | null> {
  const log = await readFile(serverLogPath(), "utf8");
  const prefix = `[dev sign-in] ${email} `;
  let link: string | null = null;
  for (const line of log.split("\n")) {
    const start = line.indexOf(prefix);
    if (start !== -1) {
      link = line.slice(start + prefix.length).trim();
    }
  }
  return link;
}

// Reads the newest magic link the server logged for this email.
export async function readSignInLink(email: string): Promise<string> {
  let link: string | null = null;
  await expect
    .poll(
      async () => {
        link = await findSignInLink(email);
        return link;
      },
      { message: `no "[dev sign-in] ${email}" line in ${serverLogPath()}` },
    )
    .not.toBeNull();

  if (link === null) {
    throw new Error("unreachable: the poll above only passes with a link");
  }
  return link;
}

// Signs in the way a person does: ask for a link, then open it. The link comes
// from the "[dev sign-in] <email> <url>" line in this project's server log.
// Use a new uniqueEmail() per test, so tests never share a user.
export async function signIn(page: Page, email: string): Promise<void> {
  await page.goto("/");
  await page.getByTestId("signin-email").fill(email);
  await page.getByTestId("signin-submit").click();
  await expect(page.getByTestId("signin-sent")).toBeVisible();

  const link = await readSignInLink(email);
  await page.goto(link);
  await expect(page).toHaveURL(/\/maps\//);
}

// Opens the seeded demo map from the maps list. Sign in first.
export async function openDemoMap(page: Page): Promise<void> {
  await page.goto("/maps/new");
  await page.locator('[data-testid="map-link"][data-demo="true"]').click();
  await expect(page.getByTestId("network-map")).toBeVisible();
}
