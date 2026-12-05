import { randomBytes } from "node:crypto";

import { expect, type Locator, type Page } from "@playwright/test";

// Helpers for specs that map a network on the fake Autumn. One turn of the
// fake takes about 6 seconds, so a map is ready in about 6 and its past jobs
// in about 12.

const RESEARCH_TIMEOUT = 40_000;

export type TestMember = {
  name: string;
  email: string;
  bought?: string;
  comments?: number;
  likes?: number;
};

// A person no earlier run has looked up, so the graph cache has never seen them.
export function newMember(
  name: string,
  did: Omit<TestMember, "name" | "email"> = { bought: "Creator Program" },
): TestMember {
  const tag = randomBytes(5).toString("hex");
  const local = name.toLowerCase().replace(/\s+/g, ".");
  return { name, email: `${local}.${tag}@example.com`, ...did };
}

// A Stan-shaped CSV file, in the columns of data/demo-audience.csv.
export function audienceCsv(members: TestMember[]): Buffer {
  const lines = [
    "name,email,handle,platform,bought_product,bought_amount,bought_date,comments_count,comments_last_date,likes_count",
  ];
  for (const member of members) {
    const bought =
      member.bought === undefined ? ",," : `${member.bought},149,2026-10-12`;
    const comments =
      member.comments === undefined
        ? ","
        : `${String(member.comments)},2026-11-20`;
    lines.push(
      `${member.name},${member.email},,,${bought},${comments},${String(member.likes ?? "")}`,
    );
  }
  return Buffer.from(lines.join("\n"));
}

export async function loadAudienceFile(
  page: Page,
  fileName: string,
  members: TestMember[],
): Promise<void> {
  await page.getByTestId("new-map-file").setInputFiles({
    name: fileName,
    mimeType: "text/csv",
    buffer: audienceCsv(members),
  });
  await expect(page.getByTestId("new-map-audience")).toContainText(fileName);
}

export async function addLink(page: Page, link: string): Promise<void> {
  await page.getByTestId("new-map-links").fill(link);
  await page.getByTestId("new-map-links").press("Enter");
  await expect(page.getByTestId("new-map-link")).toHaveCount(1);
}

// Clicks "Map my network" and returns the new map's id once its page is open.
export async function startMap(page: Page): Promise<string> {
  await page.getByTestId("new-map-submit").click();
  await expect(page).toHaveURL(/\/maps\/(?!new$)[^/]+$/);
  return new URL(page.url()).pathname.split("/").pop() ?? "";
}

export async function waitForMap(page: Page): Promise<void> {
  await expect(page.getByTestId("map-status")).toHaveAttribute(
    "data-status",
    "READY",
    { timeout: RESEARCH_TIMEOUT },
  );
  await expect(page.getByTestId("map-progress")).toBeHidden();
}

// Waits for the past-jobs pass that follows a map to finish.
export async function waitForPastJobs(page: Page): Promise<void> {
  const indicator = page.getByTestId("past-jobs-indicator");
  await expect(indicator).toBeVisible({ timeout: RESEARCH_TIMEOUT });
  await expect(indicator).toBeHidden({ timeout: RESEARCH_TIMEOUT });
}

export function personNode(page: Page, name: string): Locator {
  return page.getByTestId("map-node-person").filter({ hasText: name });
}

export function mapLink(page: Page, mapId: string): Locator {
  return page.locator(`[data-testid="map-link"][data-map-id="${mapId}"]`);
}

// "2 people · 14 credits" on the maps list becomes 14.
export async function readCredits(page: Page, mapId: string): Promise<number> {
  const summary = mapLink(page, mapId).getByTestId("map-link-summary");
  await expect(summary).toContainText("credits");
  const text = await summary.innerText();
  const match = /([\d,]+) credits/.exec(text);
  return Number((match?.[1] ?? "").replace(/,/g, ""));
}

export async function readNumber(locator: Locator): Promise<number> {
  const text = await locator.innerText();
  return Number(text.replace(/,/g, ""));
}
