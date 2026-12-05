// The perf run. It measures a production build, never `next dev`:
//   pnpm build && pnpm exec eve build && pnpm perf <label>
// Results print as a table and are saved to .perf/<label>.json. When
// .perf/baseline.json exists, the table also shows the baseline numbers.
// PERF_QUICK=1 does a few runs of each thing, to check the script itself.
//
// It needs the local Supabase stack (scripts/prepare-env.sh). It refuses to run
// against a hosted database, and it blanks every paid key before it starts.
import "dotenv/config";
import "./no-paid-keys";

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { chromium, type Browser } from "@playwright/test";
import { createTRPCClient, httpBatchStreamLink } from "@trpc/client";
import SuperJSON from "superjson";
import { z } from "zod";

import type { AppRouter } from "@/server/api/root";

import {
  cookieHeader,
  loadPageCold,
  signInAs,
  timeClick,
  timeSearch,
  type PageLoad,
  type SignedIn,
} from "./browser";
import { measureSearchParts } from "./parts";
import {
  countServerPools,
  PERF_DIR,
  startServer,
  stopServer,
  summarizeTrace,
  traced,
  type AppServer,
  type TraceEvent,
  type TraceSummary,
} from "./server";
import { summarize, type Summary } from "./stats";

const PORT = Number(process.env.PERF_PORT ?? "4731");
const DB_CONTAINER = "supabase_db_warm-path";
const DEMO_MAP = "demo-map";
const BIG_MAP = "perf-big-map";
const QUERIES = ["Notion", "Shopify", "RBC"];
const MCP_QUESTION = "Who can connect me with someone at RBC?";

const QUICK = process.env.PERF_QUICK === "1";
const WARMUPS = QUICK ? 1 : 5;
const SERVER_RUNS = QUICK ? 3 : 30;
const BROWSER_SEARCH_RUNS = QUICK ? 2 : 15;
const PAGE_LOAD_RUNS = QUICK ? 1 : 8;
const COLD_RUNS = QUICK ? 1 : 5;
const PARTS_RUNS = QUICK ? 5 : 100;

// The pretend network for the second pass. The app and the database share one
// laptop here, so a round trip is nearly free. In production each one crosses
// a network. These are round numbers for a same-region setup, not measurements.
const DELAYS = { PERF_DB_DELAY_MS: "3", PERF_HTTP_DELAY_MS: "30" };
const DELAY_NOTE = "with 3 ms per query and 30 ms per Supabase call";

type Report = {
  label: string;
  commit: string;
  when: string;
  loadAverage: number[];
  timings: Record<string, Summary>;
  // Counts that are not timed: bytes, round trips, queries.
  facts: Record<string, number | string>;
  traces: Record<string, TraceSummary>;
  // The people on the path cards for each query, top card first.
  paths: Record<string, string[]>;
  // Requests made and rows written, so a fast number is known to be real work.
  work: Record<string, number>;
  errors: string[];
};

const baselineSchema = z.object({
  timings: z.record(z.string(), z.object({ median: z.number() })),
  facts: z.record(z.string(), z.union([z.number(), z.string()])),
  paths: z.record(z.string(), z.array(z.string())),
});
type Baseline = z.infer<typeof baselineSchema>;

const mcpTextSchema = z.object({
  content: z.array(z.object({ type: z.literal("text"), text: z.string() })),
});
const mcpOutputSchema = z.object({
  paths: z.array(z.object({ person: z.string() })),
});

type Signed = { demo: SignedIn; big: SignedIn };

// One pass over the server. The second pass adds the pretend network.
type Pass = { server: AppServer; signed: Signed; note: string; runs: number };

function requireEnv(name: string): string {
  const value = process.env[name];
  if (value === undefined || value === "") {
    throw new Error(`${name} is not set. Run scripts/prepare-env.sh first.`);
  }
  return value;
}

function localDatabaseName(): string {
  const url = new URL(requireEnv("DATABASE_URL"));
  if (url.hostname !== "127.0.0.1" && url.hostname !== "localhost") {
    throw new Error("The perf run only works against the local database.");
  }
  return url.pathname.slice(1);
}

function psql(database: string, args: string[], input: string): string {
  return execFileSync(
    "docker",
    ["exec", "-i", DB_CONTAINER, "psql", "-U", "postgres", "-d", database]
      .concat(["-tA", "-v", "ON_ERROR_STOP=1"])
      .concat(args),
    { input, encoding: "utf8" },
  ).trim();
}

const COUNT_SEARCHES = 'select count(*) from "Search";';
const COUNT_BIG_MAP_PEOPLE = `select count(*) from "Person" where "mapId" = '${BIG_MAP}';`;

function samePaths(left: string[], right: string[]): boolean {
  return left.join("|") === right.join("|");
}

function addWork(report: Report, name: string): void {
  report.work[name] = (report.work[name] ?? 0) + 1;
}

function addSample(samples: Map<string, number[]>, name: string, ms: number) {
  samples.set(name, (samples.get(name) ?? []).concat(ms));
}

function saveTrace(report: Report, name: string, events: TraceEvent[]): void {
  report.traces[name] = summarizeTrace(
    events,
    requireEnv("NEXT_PUBLIC_SUPABASE_URL"),
  );
}

// The pretend-network pass makes the same requests as the first pass, so only
// the first pass keeps its traces.
function savePassTrace(
  pass: Pass,
  report: Report,
  name: string,
  events: TraceEvent[],
): void {
  if (pass.note === "") {
    saveTrace(report, name, events);
  }
}

async function measureServerPages(pass: Pass, report: Report): Promise<void> {
  const { server, signed, note } = pass;
  const pages = [
    { name: "sign-in page", path: "/", cookie: "" },
    {
      name: "/maps/new",
      path: "/maps/new",
      cookie: cookieHeader(signed.demo.cookies),
    },
    {
      name: "map page, 29 people",
      path: `/maps/${DEMO_MAP}`,
      cookie: cookieHeader(signed.demo.cookies),
    },
    {
      name: "map page, 60 people",
      path: `/maps/${BIG_MAP}`,
      cookie: cookieHeader(signed.big.cookies),
    },
  ];

  const firstByte = new Map<string, number[]>();
  const whole = new Map<string, number[]>();

  // Pages take turns, so warm-up and drift land on all of them alike.
  for (let run = 0; run < WARMUPS + pass.runs; run += 1) {
    for (const page of pages) {
      const startedAt = performance.now();
      const response = await fetch(server.baseURL + page.path, {
        headers: { cookie: page.cookie },
        redirect: "manual",
      });
      const firstByteMs = performance.now() - startedAt;
      const html = await response.text();
      const wholeMs = performance.now() - startedAt;

      addWork(report, "page requests");
      if (response.status !== 200) {
        report.errors.push(`${page.path} answered ${String(response.status)}`);
      }
      report.facts[`${page.name}: HTML bytes`] = html.length;

      if (run >= WARMUPS) {
        addSample(firstByte, page.name, firstByteMs);
        addSample(whole, page.name, wholeMs);
      }
    }
  }

  for (const page of pages) {
    report.timings[`server${note}: ${page.name}, first byte`] = summarize(
      firstByte.get(page.name) ?? [],
    );
    report.timings[`server${note}: ${page.name}, whole response`] = summarize(
      whole.get(page.name) ?? [],
    );

    const events = await traced(server, async () => {
      await fetch(server.baseURL + page.path, {
        headers: { cookie: page.cookie },
        redirect: "manual",
      });
    });
    savePassTrace(pass, report, `GET ${page.name}`, events);
  }
}

function trpcClient(server: AppServer, signedIn: SignedIn) {
  return createTRPCClient<AppRouter>({
    links: [
      httpBatchStreamLink({
        url: `${server.baseURL}/api/trpc`,
        transformer: SuperJSON,
        headers: { cookie: cookieHeader(signedIn.cookies) },
      }),
    ],
  });
}

// Runs one search through the tRPC route and checks what came back.
async function searchOnce(
  server: AppServer,
  signedIn: SignedIn,
  query: string,
  report: Report,
): Promise<number> {
  const trpc = trpcClient(server, signedIn);
  const startedAt = performance.now();
  const found = await trpc.search.run.mutate({
    mapId: DEMO_MAP,
    query,
    goal: "PARTNER",
  });
  const ms = performance.now() - startedAt;

  const names: string[] = [];
  for (const path of found.search.paths) {
    names.push(path.personName);
  }
  const expected = report.paths[query];
  if (expected === undefined) {
    report.paths[query] = names;
  } else if (!samePaths(expected, names)) {
    report.errors.push(`search.run gave different paths for ${query}`);
  }
  if (names.length === 0 || found.search.draft === null) {
    report.errors.push(`search.run found no path or no ask for ${query}`);
  }
  addWork(report, "search.run calls");
  return ms;
}

async function measureSearchCalls(pass: Pass, report: Report): Promise<void> {
  const { server, signed, note } = pass;
  const times = new Map<string, number[]>();

  for (let run = 0; run < WARMUPS + pass.runs; run += 1) {
    for (const query of QUERIES) {
      const ms = await searchOnce(server, signed.demo, query, report);
      if (run >= WARMUPS) {
        addSample(times, query, ms);
      }
    }
  }

  for (const query of QUERIES) {
    const count = report.paths[query]?.length ?? 0;
    report.timings[
      `server${note}: search.run ${query} (${String(count)} paths)`
    ] = summarize(times.get(query) ?? []);
  }

  const events = await traced(server, async () => {
    await searchOnce(server, signed.demo, "Shopify", report);
  });
  savePassTrace(pass, report, "search.run Shopify", events);

  const answer = await fetch(`${server.baseURL}/api/trpc/search.run`, {
    method: "POST",
    headers: {
      cookie: cookieHeader(signed.demo.cookies),
      "content-type": "application/json",
    },
    body: JSON.stringify(
      SuperJSON.serialize({
        mapId: DEMO_MAP,
        query: "Shopify",
        goal: "PARTNER",
      }),
    ),
  });
  const answerText = await answer.text();
  if (answer.status !== 200) {
    report.errors.push("the plain search.run request was not a 200");
  }
  report.facts["search.run answer bytes (Shopify, unpacked)"] =
    answerText.length;
}

async function measureMcp(pass: Pass, report: Report): Promise<void> {
  const { server, signed, note } = pass;
  const trpc = trpcClient(server, signed.demo);
  const created = await trpc.mcpKeys.create.mutate();

  const transport = new StreamableHTTPClientTransport(
    new URL("/api/mcp", server.baseURL),
    {
      requestInit: { headers: { Authorization: `Bearer ${created.key}` } },
    },
  );
  const client = new Client({ name: "warm-path-perf", version: "1.0.0" });
  await client.connect(transport);

  async function callOnce(): Promise<number> {
    const startedAt = performance.now();
    const called = await client.callTool({
      name: "find_connection",
      arguments: { query: MCP_QUESTION },
    });
    const ms = performance.now() - startedAt;

    const text = mcpTextSchema.safeParse(called);
    const firstText = text.success ? (text.data.content[0]?.text ?? "") : "";
    let json: unknown = null;
    try {
      json = JSON.parse(firstText);
    } catch {
      json = null;
    }
    const output = mcpOutputSchema.safeParse(json);
    const names: string[] = [];
    if (output.success) {
      for (const path of output.data.paths) {
        names.push(path.person);
      }
    }
    if (!samePaths(names, report.paths.RBC ?? [])) {
      report.errors.push("the MCP tool gave different paths for RBC");
    }
    addWork(report, "MCP tool calls");
    return ms;
  }

  const times: number[] = [];
  for (let run = 0; run < WARMUPS + pass.runs; run += 1) {
    const ms = await callOnce();
    if (run >= WARMUPS) {
      times.push(ms);
    }
  }
  report.timings[`server${note}: MCP find_connection call`] = summarize(times);

  const events = await traced(server, async () => {
    await callOnce();
  });
  savePassTrace(pass, report, "MCP find_connection call", events);

  await client.close();
  await trpc.mcpKeys.revoke.mutate({ keyId: created.summary.id });
}

async function measureBrowserSearch(pass: Pass, report: Report): Promise<void> {
  const { server, signed, note } = pass;
  const page = await signed.demo.context.newPage();
  await page.goto(`${server.baseURL}/maps/${DEMO_MAP}`);
  await page.getByTestId("network-map").waitFor();

  const inPage = new Map<string, number[]>();
  const painted = new Map<string, number[]>();

  for (let run = 0; run < WARMUPS + pass.runs; run += 1) {
    for (const query of QUERIES) {
      const result = await timeSearch(page, query);
      addWork(report, "browser searches");
      if (!samePaths(result.names, report.paths[query] ?? [])) {
        report.errors.push(`the page showed different paths for ${query}`);
      }
      if (result.litPeople === 0) {
        report.errors.push(`no lit person on the map for ${query}`);
      }
      if (run >= WARMUPS) {
        addSample(inPage, query, result.inPageMs);
        addSample(painted, query, result.paintedMs);
      }
    }
  }

  for (const query of QUERIES) {
    report.timings[`browser${note}: Enter to result in the page, ${query}`] =
      summarize(inPage.get(query) ?? []);
    report.timings[`browser${note}: Enter to result painted, ${query}`] =
      summarize(painted.get(query) ?? []);
  }

  const events = await traced(server, async () => {
    await timeSearch(page, "Shopify");
  });
  savePassTrace(pass, report, "browser: one search (Shopify)", events);
  await page.close();
}

// Moving between pages inside the app, the way a judge clicks around: from the
// map to the list of maps, and from the list back to the demo map.
async function measureClicks(pass: Pass, report: Report): Promise<void> {
  const { server, signed, note } = pass;
  const page = await signed.demo.context.newPage();
  await page.goto(`${server.baseURL}/maps/${DEMO_MAP}`);
  await page.waitForLoadState("networkidle");

  const toList: number[] = [];
  const toMap: number[] = [];
  for (let run = 0; run < 1 + pass.runs; run += 1) {
    const listMs = await timeClick(
      page,
      page.getByTestId("wordmark"),
      "map-list",
    );
    await page.waitForLoadState("networkidle");
    const mapMs = await timeClick(
      page,
      page.locator('[data-testid="map-link"][data-demo="true"]'),
      "network-map",
    );
    await page.waitForLoadState("networkidle");
    addWork(report, "browser clicks to another page");
    if (run >= 1) {
      toList.push(listMs);
      toMap.push(mapMs);
    }
  }

  report.timings[`browser${note}: click to the list of maps in the page`] =
    summarize(toList);
  report.timings[`browser${note}: click to the demo map in the page`] =
    summarize(toMap);

  const listEvents = await traced(server, async () => {
    await timeClick(page, page.getByTestId("wordmark"), "map-list");
  });
  savePassTrace(pass, report, "browser: click to the list of maps", listEvents);
  const mapEvents = await traced(server, async () => {
    await timeClick(
      page,
      page.locator('[data-testid="map-link"][data-demo="true"]'),
      "network-map",
    );
  });
  savePassTrace(pass, report, "browser: click to the demo map", mapEvents);
  await page.close();
}

type PageToLoad = {
  name: string;
  path: string;
  marker: string;
  signedIn: SignedIn | null;
};

async function measurePageLoads(
  server: AppServer,
  browser: Browser,
  pages: PageToLoad[],
  report: Report,
): Promise<void> {
  const loads = new Map<string, PageLoad[]>();

  async function loadOnce(page: PageToLoad): Promise<PageLoad> {
    addWork(report, "browser page loads");
    return loadPageCold({
      browser,
      baseURL: server.baseURL,
      cookies: page.signedIn?.cookies ?? [],
      path: page.path,
      marker: page.marker,
    });
  }

  for (let run = 0; run < 1 + PAGE_LOAD_RUNS; run += 1) {
    for (const page of pages) {
      const load = await loadOnce(page);
      if (run >= 1) {
        loads.set(page.name, (loads.get(page.name) ?? []).concat(load));
      }
    }
  }

  for (const page of pages) {
    const samples = loads.get(page.name) ?? [];
    const firstByte: number[] = [];
    const firstPaint: number[] = [];
    const largestPaint: number[] = [];
    const interactive: number[] = [];
    for (const sample of samples) {
      firstByte.push(sample.ttfb);
      firstPaint.push(sample.firstPaint);
      largestPaint.push(sample.largestPaint);
      interactive.push(sample.interactive);
    }
    report.timings[`browser: ${page.name}, first byte`] = summarize(firstByte);
    report.timings[`browser: ${page.name}, first paint`] =
      summarize(firstPaint);
    report.timings[`browser: ${page.name}, largest paint`] =
      summarize(largestPaint);
    report.timings[`browser: ${page.name}, ready for input`] =
      summarize(interactive);

    const last = samples[samples.length - 1];
    if (last !== undefined) {
      report.facts[`${page.name}: JS bytes over the wire`] = last.jsWireBytes;
      report.facts[`${page.name}: JS bytes unpacked`] = last.jsBytes;
      report.facts[`${page.name}: script files`] = last.scripts;
      report.facts[`${page.name}: requests that reach server code`] =
        `${String(last.serverRequests.length)}: ${last.serverRequests.join(", ")}`;
    }

    const events = await traced(server, async () => {
      await loadOnce(page);
    });
    saveTrace(report, `browser: load ${page.name}`, events);
  }
}

// The first map page and the first search after a server start. This is the
// closest a laptop gets to a serverless cold start: the route's code is not
// loaded yet, the database pool is empty and no signing key is cached.
async function measureColdStarts(signed: Signed, report: Report) {
  const firstPage: number[] = [];
  const firstSearch: number[] = [];

  async function firstRequests(server: AppServer): Promise<void> {
    const startedAt = performance.now();
    const response = await fetch(`${server.baseURL}/maps/${DEMO_MAP}`, {
      headers: { cookie: cookieHeader(signed.demo.cookies) },
      redirect: "manual",
    });
    await response.text();
    firstPage.push(performance.now() - startedAt);
    if (response.status !== 200) {
      report.errors.push("the first map page after a start was not a 200");
    }
    firstSearch.push(await searchOnce(server, signed.demo, "Shopify", report));
  }

  // One extra start at the end is traced, and its times are not kept.
  for (let run = 0; run < COLD_RUNS + 1; run += 1) {
    const server = await startServer(PORT, {});
    try {
      if (run < COLD_RUNS) {
        await firstRequests(server);
      } else {
        const events = await traced(server, () => firstRequests(server));
        firstPage.pop();
        firstSearch.pop();
        saveTrace(report, "first map page and search after a start", events);
      }
    } finally {
      await stopServer(server);
    }
  }

  report.timings["server: first map page after a start"] = summarize(firstPage);
  report.timings["server: first search.run after a start"] =
    summarize(firstSearch);
}

function formatSummary(summary: Summary): string {
  return `${String(summary.median)} (${String(summary.min)} to ${String(summary.max)})`;
}

function printReport(report: Report, baseline: Baseline): void {
  console.log(`\n## ${report.label} at ${report.commit}`);
  console.log(
    "\n| What (ms) | median (fastest to slowest) | runs | baseline median |",
  );
  console.log("| --- | --- | --- | --- |");
  for (const [name, summary] of Object.entries(report.timings)) {
    const before = baseline.timings[name]?.median ?? "";
    console.log(
      `| ${name} | ${formatSummary(summary)} | ${String(summary.runs)} | ${String(before)} |`,
    );
  }

  console.log("\n| Fact | value | baseline |");
  console.log("| --- | --- | --- |");
  for (const [name, value] of Object.entries(report.facts)) {
    console.log(
      `| ${name} | ${String(value)} | ${String(baseline.facts[name] ?? "")} |`,
    );
  }

  console.log(
    "\n| One request | Supabase calls | queries | query ms | statements |",
  );
  console.log("| --- | --- | --- | --- | --- |");
  for (const [name, trace] of Object.entries(report.traces)) {
    console.log(
      `| ${name} | ${String(trace.authCalls)} | ${String(trace.queries)} | ${String(trace.queryMs)} | ${trace.statements.join(", ")} |`,
    );
  }

  for (const query of QUERIES) {
    const now = report.paths[query] ?? [];
    const before = baseline.paths[query];
    let verdict = "no baseline";
    if (before !== undefined) {
      verdict = samePaths(before, now)
        ? "same as baseline"
        : "DIFFERENT FROM BASELINE";
    }
    console.log(`\npaths for ${query} (${verdict}): ${now.join(", ")}`);
  }

  console.log(`\nwork done: ${JSON.stringify(report.work)}`);
  console.log(`errors: ${String(report.errors.length)}`);
  for (const error of report.errors) {
    console.log(`  ${error}`);
  }
}

function readBaseline(): Baseline {
  const empty = { timings: {}, facts: {}, paths: {} };
  const file = `${PERF_DIR}/baseline.json`;
  if (!existsSync(file)) {
    return empty;
  }
  const parsed = baselineSchema.safeParse(
    JSON.parse(readFileSync(file, "utf8")),
  );
  return parsed.success ? parsed.data : empty;
}

async function main(): Promise<void> {
  const label = process.argv[2] ?? "run";
  const database = localDatabaseName();
  const supabaseUrl = requireEnv("NEXT_PUBLIC_SUPABASE_URL");
  const supabaseAnonKey = requireEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  const serviceRoleKey = requireEnv("SUPABASE_SERVICE_ROLE_KEY");

  const report: Report = {
    label,
    commit: execFileSync("git", ["rev-parse", "--short", "HEAD"], {
      encoding: "utf8",
    }).trim(),
    when: new Date().toISOString(),
    loadAverage: os.loadavg(),
    timings: {},
    facts: {},
    traces: {},
    paths: {},
    work: {},
    errors: [],
  };

  const browser = await chromium.launch();
  const searchRowsBefore = Number(psql(database, [], COUNT_SEARCHES));

  let server = await startServer(PORT, {});
  try {
    const signIn = {
      browser,
      baseURL: server.baseURL,
      supabaseUrl,
      serviceRoleKey,
    };
    const signed: Signed = {
      demo: await signInAs({ ...signIn, email: "perf-demo@example.com" }),
      big: await signInAs({ ...signIn, email: "perf-big@example.com" }),
    };
    psql(
      database,
      ["-v", `owner=${signed.big.userId}`],
      readFileSync("scripts/perf/big-map.sql", "utf8"),
    );
    report.facts["people on the 60-person map"] = Number(
      psql(database, [], COUNT_BIG_MAP_PEOPLE),
    );

    const pass: Pass = { server, signed, note: "", runs: SERVER_RUNS };
    await measureServerPages(pass, report);
    await measureSearchCalls(pass, report);
    await measureMcp(pass, report);
    await measureBrowserSearch({ ...pass, runs: BROWSER_SEARCH_RUNS }, report);
    await measureClicks({ ...pass, runs: PAGE_LOAD_RUNS }, report);
    await measurePageLoads(
      server,
      browser,
      [
        {
          name: "sign-in page",
          path: "/",
          marker: "signin-email",
          signedIn: null,
        },
        {
          name: "/maps/new",
          path: "/maps/new",
          marker: "map-link",
          signedIn: signed.demo,
        },
        {
          name: "map page, 29 people",
          path: `/maps/${DEMO_MAP}`,
          marker: "search-input",
          signedIn: signed.demo,
        },
        {
          name: "map page, 60 people",
          path: `/maps/${BIG_MAP}`,
          marker: "search-input",
          signedIn: signed.big,
        },
      ],
      report,
    );
    report.facts["database pools the server built"] = countServerPools(server);
    await stopServer(server);

    await measureColdStarts(signed, report);

    server = await startServer(PORT, DELAYS);
    const slowPass: Pass = {
      server,
      signed,
      note: ` (${DELAY_NOTE})`,
      runs: Math.ceil(SERVER_RUNS / 2),
    };
    await measureServerPages(slowPass, report);
    await measureSearchCalls(slowPass, report);
    await measureMcp(slowPass, report);
    await measureBrowserSearch(
      { ...slowPass, runs: Math.ceil(BROWSER_SEARCH_RUNS / 2) },
      report,
    );
    await measureClicks({ ...slowPass, runs: PAGE_LOAD_RUNS }, report);
    await stopServer(server);

    // The Ask page only shows the chat when a model key is set. This key is
    // not real and the run never sends a message, so no model is called.
    server = await startServer(PORT, { OPENROUTER_API_KEY: "perf-not-a-key" });
    await measurePageLoads(
      server,
      browser,
      [
        {
          name: "Ask page (/agent)",
          path: "/agent",
          marker: "agent-input",
          signedIn: signed.demo,
        },
      ],
      report,
    );
    await stopServer(server);

    const parts = await measureSearchParts({
      supabaseUrl,
      supabaseAnonKey,
      cookies: signed.demo.cookies,
      userId: signed.demo.userId,
      email: signed.demo.email,
      mapId: DEMO_MAP,
      bigMapId: BIG_MAP,
      bigMapUserId: signed.big.userId,
      queries: QUERIES,
      runs: PARTS_RUNS,
    });
    Object.assign(report.timings, parts);
  } finally {
    await stopServer(server);
    await browser.close();
  }

  report.work["Search rows written"] =
    Number(psql(database, [], COUNT_SEARCHES)) - searchRowsBefore;

  writeFileSync(
    `${PERF_DIR}/${label}.json`,
    JSON.stringify(report, null, 2) + "\n",
  );
  printReport(report, readBaseline());

  if (report.errors.length > 0) {
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
