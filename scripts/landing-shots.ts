// Screenshots of the landing page for a design check. Start the app with
// scripts/dev-agent.sh first, then:
//   pnpm exec tsx scripts/landing-shots.ts
// Images land in .logs/landing/: the full page at 1440 and 390 wide, the same
// with reduced motion, and each demo at a few moments of its loop.
import { mkdir, readFile } from "node:fs/promises";

import { chromium, type Page } from "@playwright/test";

const OUT_DIR = ".logs/landing";
const baseURL = (await readFile(".logs/dev.url", "utf8")).trim();

const SIZES = [
  { label: "1440", width: 1440, height: 900 },
  { label: "390", width: 390, height: 844 },
];

// Each demo, where it sits, and the moments of its loop worth a look
// (milliseconds after it scrolls into view).
const DEMOS = [
  { name: "map", selector: ".wp-map", moments: [300, 2800, 9500, 15500] },
  { name: "pipeline", selector: ".wp-pipe", moments: [1800, 3600, 6500] },
  { name: "goals", selector: "#goals ol", moments: [2500, 8000, 14000] },
  { name: "network", selector: ".wp-graph", moments: [2200, 4200, 7500] },
];

// Demos below the fold load when scrolled near, so walk the page once.
async function loadWholePage(page: Page): Promise<void> {
  const height = await page.evaluate(() => document.body.scrollHeight);
  for (let y = 0; y < height; y += 500) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    await page.waitForTimeout(150);
  }
  for (const demo of DEMOS) {
    await page.locator(demo.selector).first().waitFor();
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(600);
}

async function shootFullPage(page: Page, name: string): Promise<void> {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await loadWholePage(page);
  await page.screenshot({ path: `${OUT_DIR}/${name}.png`, fullPage: true });
  console.log(`${OUT_DIR}/${name}.png`);
}

async function shootDemoMoments(page: Page, label: string): Promise<void> {
  for (const demo of DEMOS) {
    // A fresh load, so every demo is filmed from the start of its loop.
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await loadWholePage(page);
    const box = page.locator(demo.selector).first();
    await box.evaluate((element) => {
      element.scrollIntoView({ block: "center" });
    });
    let waited = 0;
    for (const moment of demo.moments) {
      await page.waitForTimeout(moment - waited);
      waited = moment;
      const path = `${OUT_DIR}/${demo.name}-${label}-${String(moment)}ms.png`;
      await box.screenshot({ path });
      console.log(path);
    }
  }
}

// The controls: keyboard focus on the header, the hover on the closing button,
// and that the button lands the cursor in the email field.
async function shootControls(page: Page, label: string): Promise<void> {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.screenshot({ path: `${OUT_DIR}/focus-header-${label}.png` });

  const closing = page.getByRole("link", { name: "Sign in" }).last();
  await closing.scrollIntoViewIfNeeded();
  await closing.hover();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT_DIR}/hover-closing-${label}.png` });

  await closing.click();
  await page.waitForTimeout(1200);
  const focused = await page.evaluate(
    () => document.activeElement?.getAttribute("data-testid") ?? "nothing",
  );
  console.log(
    `[controls ${label}] after the closing button, focus is on: ${focused}`,
  );
  await page.screenshot({ path: `${OUT_DIR}/focus-email-${label}.png` });
}

await mkdir(OUT_DIR, { recursive: true });
const browser = await chromium.launch();

for (const size of SIZES) {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: size.width, height: size.height },
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  page.on("console", (message) => {
    if (message.type() === "error" || message.text().includes("stageshow")) {
      console.log(`[browser ${size.label}] ${message.text()}`);
    }
  });
  await shootFullPage(page, `landing-${size.label}`);
  await page.screenshot({ path: `${OUT_DIR}/fold-${size.label}.png` });
  await shootDemoMoments(page, size.label);
  await shootControls(page, size.label);
  await context.close();

  const still = await browser.newContext({
    baseURL,
    viewport: { width: size.width, height: size.height },
    deviceScaleFactor: 2,
    reducedMotion: "reduce",
  });
  await shootFullPage(await still.newPage(), `reduced-motion-${size.label}`);
  await still.close();
}

await browser.close();
