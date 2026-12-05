import { spawn, type ChildProcess } from "node:child_process";
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";

import { z } from "zod";

import { sleep } from "./stats";

// Starts the production build (`next start`) with scripts/perf/trace-preload.mjs
// loaded, and reads what the preload recorded.

export const PERF_DIR = ".perf";
const TRACE_FILE = `${PERF_DIR}/trace.jsonl`;
const SERVER_LOG = `${PERF_DIR}/server.log`;

// Blank keys, so a perf run can never reach a paid service. Next does not let
// .env replace a variable that is already set, even to an empty string.
const NO_PAID_KEYS = {
  AUTUMN_API_KEY: "",
  AUTUMN_FAKE: "",
  OPENROUTER_API_KEY: "",
  OPENROUTER_MODEL: "",
  APP_URL: "",
};

export type AppServer = {
  baseURL: string;
  child: ChildProcess;
};

const traceEventSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("fetch"),
    url: z.string(),
    status: z.number(),
    ms: z.number(),
  }),
  z.object({
    kind: z.literal("pg"),
    text: z.string(),
    rows: z.number().nullable(),
    ms: z.number(),
  }),
  z.object({ kind: z.literal("pool"), pid: z.number() }),
]);
export type TraceEvent = z.infer<typeof traceEventSchema>;

async function isUp(baseURL: string): Promise<boolean> {
  try {
    const response = await fetch(baseURL, { redirect: "manual" });
    return response.status === 200;
  } catch {
    return false;
  }
}

export async function startServer(
  port: number,
  extraEnv: Record<string, string>,
): Promise<AppServer> {
  if (
    !existsSync(".next/BUILD_ID") ||
    !existsSync(".output/server/index.mjs")
  ) {
    throw new Error(
      "No production build. Run: pnpm build && pnpm exec eve build",
    );
  }

  const baseURL = `http://localhost:${String(port)}`;
  if (await isUp(baseURL)) {
    throw new Error(`Something already answers on ${baseURL}. Stop it first.`);
  }

  mkdirSync(PERF_DIR, { recursive: true });
  writeFileSync(TRACE_FILE, "");
  const log = openSync(SERVER_LOG, "a");

  const child = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "--port", String(port)],
    {
      env: {
        ...process.env,
        ...NO_PAID_KEYS,
        ...extraEnv,
        NODE_OPTIONS: "--import ./scripts/perf/trace-preload.mjs",
        PERF_TRACE_FILE: TRACE_FILE,
      },
      stdio: ["ignore", log, log],
      // Its own process group, so stopServer can also stop the eve agent that
      // Next starts beside itself.
      detached: true,
    },
  );
  closeSync(log);

  const server = { baseURL, child };
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (child.exitCode !== null) {
      break;
    }
    if (await isUp(baseURL)) {
      return server;
    }
    await sleep(200);
  }
  await stopServer(server);
  throw new Error(`The server did not start on ${baseURL}. See ${SERVER_LOG}`);
}

export async function stopServer(server: AppServer): Promise<void> {
  const pid = server.child.pid;
  if (pid === undefined || server.child.exitCode !== null) {
    return;
  }
  const exited = new Promise((resolve) => server.child.once("exit", resolve));
  process.kill(-pid, "SIGTERM");
  await exited;
  // The eve agent gets the same signal and needs a moment to free its port.
  await sleep(500);
}

function readEventsFrom(offset: number): TraceEvent[] {
  const text = readFileSync(TRACE_FILE, "utf8").slice(offset);
  const events: TraceEvent[] = [];
  for (const line of text.split("\n")) {
    if (line === "") {
      continue;
    }
    const event = traceEventSchema.safeParse(JSON.parse(line));
    if (!event.success) {
      throw new Error(`Unreadable trace line: ${line}`);
    }
    events.push(event.data);
  }
  return events;
}

// Runs `work` with recording on and returns what the server did meanwhile.
// Recording is off for every timed run, so the file writes never slow them.
export async function traced(
  server: AppServer,
  work: () => Promise<void>,
): Promise<TraceEvent[]> {
  const pid = server.child.pid;
  if (pid === undefined) {
    throw new Error("The server has no process id.");
  }

  process.kill(pid, "SIGUSR2");
  await sleep(100);
  const offset = statSync(TRACE_FILE).size;

  await work();
  // Lets work that outlives the response, such as a late save, land in the file.
  await sleep(300);

  const events = readEventsFrom(offset);
  process.kill(pid, "SIGUSR2");
  await sleep(100);
  return events;
}

function statementLabel(text: string): string {
  const verb = text.trim().split(/\s+/)[0]?.toUpperCase() ?? "?";
  const table = /(?:FROM|INTO|UPDATE)\s+"public"\."(\w+)"/.exec(text)?.[1];
  return table === undefined ? verb : `${verb} ${table}`;
}

export type TraceSummary = {
  // Requests to Supabase Auth, the only outside service a page load can reach.
  authCalls: number;
  otherCalls: string[];
  queries: number;
  queryMs: number;
  statements: string[];
};

export function summarizeTrace(
  events: TraceEvent[],
  supabaseUrl: string,
): TraceSummary {
  const summary: TraceSummary = {
    authCalls: 0,
    otherCalls: [],
    queries: 0,
    queryMs: 0,
    statements: [],
  };

  for (const event of events) {
    if (event.kind === "pg") {
      summary.queries += 1;
      summary.queryMs += event.ms;
      summary.statements.push(statementLabel(event.text));
    } else if (event.kind === "pool") {
      continue;
    } else if (event.url.startsWith(supabaseUrl)) {
      summary.authCalls += 1;
    } else {
      summary.otherCalls.push(event.url);
    }
  }

  summary.queryMs = Math.round(summary.queryMs * 10) / 10;
  return summary;
}

// How many database pools the app server has built since it started. One is
// right. The eve agent runs in its own process and is not counted.
export function countServerPools(server: AppServer): number {
  let pools = 0;
  for (const event of readEventsFrom(0)) {
    if (event.kind === "pool" && event.pid === server.child.pid) {
      pools += 1;
    }
  }
  return pools;
}
