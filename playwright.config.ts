import { createHash } from "node:crypto";

import { defineConfig, devices } from "@playwright/test";

// Two copies of the app run during tests:
//   fake    AUTUMN_FAKE=1 EMAIL_FAKE=1. Almost every spec runs here.
//   nokeys  no keys and no fakes. Only *.nokeys.spec.ts runs here.
// Run scripts/prepare-db.sh first (pnpm test:e2e does) so the database exists.

// Each checkout gets its own pair of ports, so worktrees can test at once.
function portBase(): number {
  const hash = createHash("sha256").update(process.cwd()).digest();
  return 4100 + (hash.readUInt16BE(0) % 450) * 2;
}

const fakePort = portBase();
const nokeysPort = fakePort + 1;
const fakeUrl = `http://localhost:${String(fakePort)}`;
const nokeysUrl = `http://localhost:${String(nokeysPort)}`;

// Blank values win over .env, so a developer's real keys never reach a test run.
const NO_KEYS = {
  AUTUMN_API_KEY: "",
  ANTHROPIC_API_KEY: "",
  RESEND_API_KEY: "",
  EMAIL_FROM: "",
  APP_URL: "",
  AUTUMN_FAKE: "",
  EMAIL_FAKE: "",
};

function devServer(name: string, port: number, env: Record<string, string>) {
  return {
    // The sign-in helper reads the magic link from this log.
    command: `mkdir -p .logs && node_modules/.bin/next dev --port ${String(port)} > .logs/e2e-${name}.log 2>&1`,
    url: `http://localhost:${String(port)}/`,
    env: { ...NO_KEYS, ...env, NEXT_DIST_DIR: `.next-e2e/${name}` },
    reuseExistingServer: false,
    timeout: 180_000,
  };
}

export default defineConfig({
  testDir: "e2e",
  outputDir: "test-results",
  fullyParallel: true,
  forbidOnly: process.env.CI !== undefined,
  retries: process.env.CI !== undefined ? 1 : 0,
  reporter: [["list"]],
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "fake",
      testIgnore: /\.nokeys\.spec\.ts$/,
      use: { ...devices["Desktop Chrome"], baseURL: fakeUrl },
    },
    {
      name: "nokeys",
      testMatch: /\.nokeys\.spec\.ts$/,
      use: { ...devices["Desktop Chrome"], baseURL: nokeysUrl },
    },
  ],
  webServer: [
    devServer("fake", fakePort, { AUTUMN_FAKE: "1", EMAIL_FAKE: "1" }),
    devServer("nokeys", nokeysPort, {}),
  ],
});
