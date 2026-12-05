import { randomBytes } from "node:crypto";
import { mkdir, readFile } from "node:fs/promises";

import { chromium, type Page } from "@playwright/test";

const OUT_DIR = ".logs/search";
const MAP_PATH = "/maps/demo-map";
const baseURL = (await readFile(".logs/dev.url", "utf8")).trim();

type Shot = {
  name: string;
  address: string;
  waitFor: string;
  clickPerson?: string;
};

const SHOTS: Shot[] = [
  { name: "idle", address: "", waitFor: "network-map" },
  { name: "notion", address: "?q=Notion", waitFor: "ask" },
  { name: "shopify", address: "?q=Shopify", waitFor: "ask" },
  { name: "rbc", address: "?q=RBC", waitFor: "ask" },
  {
    name: "promote",
    address: "?q=Maya+Okafor&goal=promote",
    waitFor: "ask",
  },
  {
    name: "retail",
    address: "?q=Juniper+Goods&goal=retail",
    waitFor: "ask",
  },
  { name: "no-path", address: "?q=Acme+Robotics", waitFor: "no-path" },
  {
    name: "person",
    address: "",
    waitFor: "person-detail",
    clickPerson: "Tobias Lindqvist",
  },
];

const SIZES = [
  { label: "1440", width: 1440, height: 900 },
  { label: "390", width: 390, height: 844 },
];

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

async function signIn(page: Page): Promise<void> {
  const email = `shots-${randomBytes(4).toString("hex")}@example.com`;
  await page.goto("/");
  await page.getByTestId("signin-email").fill(email);
  await page.getByTestId("signin-submit").click();
  await page.getByTestId("signin-sent").waitFor();
  await page.goto(await readSignInLink(email));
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
  await signIn(page);

  for (const shot of SHOTS) {
    await page.goto(`${MAP_PATH}${shot.address}`);
    await page.getByTestId("network-map").waitFor();
    if (shot.clickPerson !== undefined) {
      await page
        .getByTestId("map-node-person")
        .filter({ hasText: shot.clickPerson })
        .getByRole("button")
        .click();
    }
    await page.getByTestId(shot.waitFor).waitFor();
    await page.waitForTimeout(700);

    const path = `${OUT_DIR}/${shot.name}-${size.label}.png`;
    await page.screenshot({ path, fullPage: size.width < 1280 });
    console.log(path);
  }

  await context.close();
}

await browser.close();
