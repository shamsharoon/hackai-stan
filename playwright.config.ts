import { createHash } from "node:crypto";

import { defineConfig, devices } from "@playwright/test";

// Two copies of the app run during tests:
//   fake    AUTUMN_FAKE=1. Almost every spec runs here.
//   nokeys  no Autumn key, no fake, no OpenRouter key. Only *.nokeys.spec.ts runs here.
// Both use the local Supabase stack and this checkout's database, which
// scripts/prepare-env.sh sets up (pnpm test:e2e runs it first).

// Each checkout gets its own pair of ports, so worktrees can test at once.
function portBase(): number {
  const hash = createHash("sha256").update(process.cwd()).digest();
  return 4100 + (hash.readUInt16BE(0) % 450) * 2;
}

const fakePort = portBase();
const nokeysPort = fakePort + 1;

// Next does not let .env replace a variable that is already set, even to an
// empty string. So these blanks keep a developer's real keys out of every test run.
const NO_KEYS = {
  AUTUMN_API_KEY: "",
  OPENROUTER_API_KEY: "",
  OPENROUTER_MODEL: "",
  APP_URL: "",
  AUTUMN_FAKE: "",
};

function devServer(name: string, port: number, env: Record<string, string>) {
  return {
    // e2e/helpers.ts reads the sign-in link from this log.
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
      use: {
        ...devices["Desktop Chrome"],
        baseURL: `http://localhost:${String(fakePort)}`,
      },
    },
    {
      name: "nokeys",
      testMatch: /\.nokeys\.spec\.ts$/,
      use: {
        ...devices["Desktop Chrome"],
        baseURL: `http://localhost:${String(nokeysPort)}`,
      },
    },
  ],
  webServer: [
    devServer("fake", fakePort, { AUTUMN_FAKE: "1" }),
    devServer("nokeys", nokeysPort, {}),
  ],
});
