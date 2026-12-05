import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

import { expect, test, type Page } from "@playwright/test";

export function uniqueEmail(label = "user"): string {
  return `${label}-${randomBytes(6).toString("hex")}@example.com`;
}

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

export async function signIn(page: Page, email: string): Promise<void> {
  await page.goto("/");
  await page.getByTestId("signin-email").fill(email);
  await page.getByTestId("signin-submit").click();
  await expect(page.getByTestId("signin-sent")).toBeVisible();

  const link = await readSignInLink(email);
  await page.goto(link);
  await expect(page).toHaveURL(/\/maps\//);
}

export async function openDemoMap(page: Page): Promise<void> {
  await page.goto("/maps/new");
  await page.locator('[data-testid="map-link"][data-demo="true"]').click();
  await expect(page.getByTestId("network-map")).toBeVisible();
}
