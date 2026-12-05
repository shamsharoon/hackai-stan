// Takes screenshots of the main pages from the running dev server, for a design
// check. Start the app with scripts/dev-agent.sh first, then:
//   pnpm exec tsx scripts/screenshots.ts
// Images land in .logs/shots/. Signs in through the dev link in .logs/dev.log.
import { randomBytes } from "node:crypto";
import { mkdir, readFile } from "node:fs/promises";

import { chromium, type Page } from "@playwright/test";

const OUT_DIR = ".logs/shots";
const baseURL = (await readFile(".logs/dev.url", "utf8")).trim();

async function readSignInLink(email: string): Promise<string> {
  const prefix = `[dev sign-in] ${email} `;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const log = await readFile(".logs/dev.log", "utf8");
    const line = log.split("\n").find((entry) => entry.includes(prefix));
    if (line !== undefined) {
      return line.slice(line.indexOf(prefix) + prefix.length).trim();
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`no "${prefix}" line in .logs/dev.log`);
}

await mkdir(OUT_DIR, { recursive: true });
const browser = await chromium.launch();

async function shoot(page: Page, name: string): Promise<void> {
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: `${OUT_DIR}/${name}.png`, fullPage: true });
  console.log(`${OUT_DIR}/${name}.png`);
}

for (const size of [
  { label: "desktop", width: 1440, height: 900 },
  { label: "mobile", width: 390, height: 844 },
]) {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: size.width, height: size.height },
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();

  await page.goto("/");
  await shoot(page, `signin-${size.label}`);

  // A sign-in link works once, so each size signs in as its own user.
  const email = `shots-${randomBytes(4).toString("hex")}@example.com`;
  await page.getByTestId("signin-email").fill(email);
  await page.getByTestId("signin-submit").click();
  await page.getByTestId("signin-sent").waitFor();
  await shoot(page, `signin-sent-${size.label}`);
  await page.goto(await readSignInLink(email));

  await page.goto("/maps/new");
  await shoot(page, `maps-new-${size.label}`);

  await page.locator('[data-testid="map-link"][data-demo="true"]').click();
  await page.getByTestId("network-map").waitFor();
  await shoot(page, `demo-map-${size.label}`);

  await page.goto("/settings");
  await shoot(page, `settings-${size.label}`);

  await context.close();
}

await browser.close();
