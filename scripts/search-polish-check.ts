// Checks the model's rewrite of the ask against the running dev server, with
// the real OPENROUTER_API_KEY from .env. It makes two paid model calls.
//   scripts/dev-agent.sh && pnpm exec tsx scripts/search-polish-check.ts
// Prints the template ask and what is on screen once the model has answered,
// then checks that an ask the creator has started editing is left alone.
import { strict as assert } from "node:assert";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";

import { chromium, type Page } from "@playwright/test";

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

async function readAsk(page: Page): Promise<string> {
  const subject = await page.getByTestId("ask-subject").inputValue();
  const body = await page.getByTestId("ask-body").inputValue();
  return `Subject: ${subject}\n\n${body}`;
}

function polishAnswered(page: Page) {
  return page.waitForResponse(
    (response) => response.url().includes("search.polish"),
    { timeout: 30_000 },
  );
}

const browser = await chromium.launch();
const page = await browser.newPage({ baseURL });

const email = `polish-${randomBytes(4).toString("hex")}@example.com`;
await page.goto("/");
await page.getByTestId("signin-email").fill(email);
await page.getByTestId("signin-submit").click();
await page.getByTestId("signin-sent").waitFor();
await page.goto(await readSignInLink(email));
await page.goto("/maps/demo-map");
await page.getByTestId("network-map").waitFor();

const ask = page.getByTestId("ask");
const input = page.getByTestId("search-input");

// 1. The template shows first. The rewrite takes its place when the model
// gives a usable one. Otherwise the template stays.
const firstAnswer = polishAnswered(page);
const startedAt = Date.now();
await input.fill("Notion");
await input.press("Enter");
await page.locator('[data-testid="ask"][data-origin="template"]').waitFor();
const templateMs = Date.now() - startedAt;
const template = await readAsk(page);
await firstAnswer;
await page.waitForTimeout(500);
const answeredMs = Date.now() - startedAt;
const origin = await ask.getAttribute("data-origin");
const shown = await readAsk(page);

console.log(`--- template ask, on screen after ${String(templateMs)} ms ---`);
console.log(template);
console.log(
  `--- after the model answered (${String(answeredMs)} ms) the ask is: ${origin ?? "?"} ---`,
);
console.log(shown);
assert.ok(shown.includes("Hi Priya"), "the ask still greets Priya by name");
assert.ok(!/\[[^\]]*\]/.test(shown), "the ask has no blank left to fill in");

// 2. An ask the creator is already editing keeps their words.
const workbench = page.getByTestId("map-workbench");
const firstSearchId = await workbench.getAttribute("data-search-id");
const answered = polishAnswered(page);
await input.fill("Stripe");
await input.press("Enter");
await page
  .locator(
    `[data-testid="map-workbench"]:not([data-search-id="${firstSearchId ?? ""}"])`,
  )
  .waitFor();
await page.getByTestId("ask-body").fill("My own words.");
await answered;
await page.waitForTimeout(500);
assert.equal(await ask.getAttribute("data-origin"), "edited");
assert.equal(
  await page.getByTestId("ask-body").inputValue(),
  "My own words.",
  "the rewrite did not replace an edited ask",
);
console.log("--- an edited ask kept its words after the rewrite came back ---");

await browser.close();
