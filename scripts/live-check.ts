import { mkdirSync, readFileSync } from "node:fs";

import { chromium, type Page } from "@playwright/test";

const appUrl = process.argv[2];
const envFile = process.argv[3];
const shotsDir = process.argv[4] ?? ".logs/evidence/live";

if (appUrl === undefined || envFile === undefined) {
  console.error(
    "usage: pnpm exec tsx scripts/live-check.ts <app-url> <env-file> [screenshot-dir]",
  );
  console.error(
    "The env file comes from `vercel env pull <file> --environment=production`.",
  );
  process.exit(2);
}

function readEnvValue(text: string, name: string): string {
  for (const line of text.split("\n")) {
    if (line.startsWith(`${name}=`)) {
      return line
        .slice(name.length + 1)
        .replace(/^"/, "")
        .replace(/"$/, "");
    }
  }
  throw new Error(`${name} is missing from the env file`);
}

const envText = readFileSync(envFile, "utf8");
const supabaseUrl = readEnvValue(envText, "NEXT_PUBLIC_SUPABASE_URL");
const serviceKey = readEnvValue(envText, "SUPABASE_SERVICE_ROLE_KEY");
const adminHeaders = {
  apikey: serviceKey,
  Authorization: `Bearer ${serviceKey}`,
  "content-type": "application/json",
};

type Check = { name: string; ok: boolean; detail: string };
const checks: Check[] = [];

function record(name: string, ok: boolean, detail = ""): void {
  checks.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}  ${detail}`);
}

type TestUser = { id: string; confirmUrl: string };

async function createTestUser(): Promise<TestUser> {
  const email = `warmpath-verify-${Date.now()}@example.com`;
  const response = await fetch(`${supabaseUrl}/auth/v1/admin/generate_link`, {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({ type: "magiclink", email }),
  });
  if (!response.ok) {
    throw new Error(`generate_link failed with ${response.status}`);
  }
  const link = (await response.json()) as {
    id: string;
    hashed_token: string;
    verification_type: string;
  };
  const confirmUrl = `${appUrl}/auth/confirm?token_hash=${link.hashed_token}&type=${link.verification_type}`;
  return { id: link.id, confirmUrl };
}

async function deleteTestUser(userId: string): Promise<void> {
  const response = await fetch(`${supabaseUrl}/auth/v1/admin/users/${userId}`, {
    method: "DELETE",
    headers: adminHeaders,
  });
  console.log(`test user removed: ${response.status}`);
}

async function searchFor(
  page: Page,
  query: string,
  expectedTop: string,
): Promise<number> {
  const input = page.getByTestId("search-input");
  await input.fill(query);
  const started = Date.now();
  await input.press("Enter");
  await page.waitForFunction(
    (name) => {
      const top = document.querySelector(
        '[data-testid="path-card"] [data-testid="path-person"]',
      );
      const lit = document.querySelector(
        '[data-kind="person"][data-lit="true"]',
      );
      return top !== null && top.textContent === name && lit !== null;
    },
    expectedTop,
    { timeout: 30_000 },
  );
  return Date.now() - started;
}

async function checkSignInAndNewMap(page: Page, user: TestUser): Promise<void> {
  await page.goto(user.confirmUrl);
  await page.waitForURL(/\/maps\//, { timeout: 30_000 });
  record(
    "sign in with a magic link lands in the app",
    true,
    new URL(page.url()).pathname,
  );

  await page.waitForTimeout(2500);
  const body = await page.locator("body").innerText();
  const balance = /[\d,]+ credits[^\n]*/i.exec(body);
  record(
    "Autumn shows connected with a balance",
    balance !== null && !/Autumn not connected/i.test(body),
    balance?.[0] ?? "",
  );
  await page.screenshot({ path: `${shotsDir}/maps-new.png` });
}

async function checkDemoMapSearch(page: Page): Promise<void> {
  await page.goto(`${appUrl}/maps/demo-map`);
  await page.getByTestId("network-map").waitFor({ timeout: 30_000 });
  const people = await page.locator('[data-kind="person"]').count();
  record("demo map draws people", people >= 20, `${people} people`);

  await searchFor(page, "Shopify", "Marcus Delgado");
  await page.waitForTimeout(4500);

  const elapsed = await searchFor(page, "Notion", "Priya Raman");
  await page.waitForFunction(
    () => {
      const ask = document.querySelector<HTMLTextAreaElement>(
        '[data-testid="ask-body"]',
      );
      return ask !== null && ask.value.includes("Hi Priya");
    },
    undefined,
    { timeout: 30_000 },
  );
  record(
    "search Notion lights a path and drafts the ask",
    true,
    `top=Priya Raman in ${elapsed} ms`,
  );
  record("search under 2 seconds", elapsed < 2000, `${elapsed} ms`);

  await page.waitForTimeout(6000);
  const ask = await page.getByTestId("ask-body").inputValue();
  record(
    "the ask has no placeholder after the model pass",
    !/\[[A-Z_]+\]|\{\{/.test(ask),
    ask.split("\n")[0] ?? "",
  );
  await page.screenshot({ path: `${shotsDir}/search-notion.png` });

  const rbcElapsed = await searchFor(
    page,
    "Who can connect me with someone at RBC?",
    "Tobias Lindqvist",
  );
  record(
    "plain question finds the RBC path",
    true,
    `top=Tobias Lindqvist in ${rbcElapsed} ms`,
  );
}

async function checkAgent(page: Page): Promise<void> {
  await page.goto(`${appUrl}/agent`);
  await page.waitForTimeout(2000);
  const body = await page.locator("body").innerText();
  record("agent page has the model connected", !/not connected/i.test(body));

  const chip = page.getByRole("button", { name: /RBC/ }).first();
  if ((await chip.count()) === 0) {
    record("agent answers the RBC question", false, "no starter question");
    return;
  }
  await chip.click();
  const answered = await page
    .getByText("Tobias Lindqvist")
    .first()
    .waitFor({ timeout: 60_000 })
    .then(() => true)
    .catch(() => false);
  record(
    "agent answers the RBC question with the same top path",
    answered,
    answered ? "Tobias Lindqvist" : "no card within 60 s",
  );
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `${shotsDir}/agent.png`, fullPage: true });
}

async function main(): Promise<number> {
  mkdirSync(shotsDir, { recursive: true });
  const user = await createTestUser();
  const browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });

  try {
    await checkSignInAndNewMap(page, user);
    await checkDemoMapSearch(page);
    await checkAgent(page);
  } catch (error) {
    record("unexpected error", false, String(error).slice(0, 300));
  } finally {
    await browser.close();
    await deleteTestUser(user.id);
  }

  let failed = 0;
  for (const check of checks) {
    if (!check.ok) {
      failed += 1;
    }
  }
  console.log(`${checks.length - failed} of ${checks.length} checks passed`);
  return failed === 0 ? 0 : 1;
}

void main().then((code) => {
  process.exit(code);
});
