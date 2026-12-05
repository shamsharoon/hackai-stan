import "dotenv/config";

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import type {
  AutumnClient,
  AutumnFailure,
  AutumnRow,
  AutumnTaskStatus,
} from "@/features/research/autumn/client";
import { AutumnRateLimitedError } from "@/features/research/autumn/errors";
import {
  createHttpAutumnClient,
  type AutumnVersion,
} from "@/features/research/autumn/httpClient";
import {
  buildMapResearch,
  buildPastJobs,
  parseMapResearchRow,
  parsePastJobsRow,
  toLookupKey,
} from "@/features/research/autumn/tasks";
import { NO_INTERACTIONS, type AudienceMember } from "@/features/maps/types";

// Proves the real Autumn client end to end with one tiny task. It spends real
// credits, so it stops the task when the spend passes --max-credits.
//
//   pnpm exec tsx scripts/autumn-smoke.cts [--version=magpie|scout|ranger]
//     [--rows=3] [--max-credits=60] [--task=<id to pick up>] [--skip-past-jobs]
//     [--with-audience]
//
// Raw replies go to .logs/autumn-smoke/. They hold real people's data, so that
// folder is never committed.

const RUN_STAMP = new Date().toISOString().replace(/[:.]/g, "-");
const LOG_DIR = path.join(process.cwd(), ".logs", "autumn-smoke", RUN_STAMP);
const POLL_MS = 4_000;
const TURN_TIMEOUT_MS = 12 * 60_000;
const CREATOR_LINKS = ["https://github.com/shamsharoon"];

// For --with-audience: one public figure looked up by a public handle, and one
// made-up person who must come back as an empty row. Both must echo their key.
const AUDIENCE: AudienceMember[] = [
  {
    name: "Guillermo Rauch",
    email: null,
    handle: "rauchg",
    platform: "github",
    interactions: NO_INTERACTIONS,
  },
  {
    name: "Priya Raman",
    email: "priya.raman@example.com",
    handle: null,
    platform: null,
    interactions: NO_INTERACTIONS,
  },
];
const VERSIONS: AutumnVersion[] = ["ranger", "scout", "magpie"];

function readFlag(name: string): string | null {
  const prefix = `--${name}=`;
  for (const arg of process.argv.slice(2)) {
    if (arg.startsWith(prefix)) {
      return arg.slice(prefix.length);
    }
    if (arg === `--${name}`) {
      return "";
    }
  }
  return null;
}

function fail(message: string): never {
  console.error(`FAILED: ${message}`);
  process.exit(1);
}

function describeFailure(failure: AutumnFailure): string {
  return `${failure.name}: ${failure.message} ${JSON.stringify(failure.cause ?? null)}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Real people's names stay out of the terminal: first name and last initial.
function shorten(name: string): string {
  const words = name.trim().split(/\s+/);
  const first = words[0] ?? "";
  const last = words.length > 1 ? words[words.length - 1] : undefined;
  if (last === undefined) {
    return first;
  }
  return `${first} ${last.charAt(0)}.`;
}

function parseJsonOrText(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

let replyCount = 0;

async function recordingFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const response = await fetch(input, init);
  const url = new URL(input instanceof Request ? input.url : input.toString());
  const method = init?.method ?? "GET";
  const text = await response.clone().text();

  replyCount += 1;
  const slug = url.pathname.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "");
  const fileName = `${String(replyCount).padStart(3, "0")}-${method}-${slug}.json`;
  const requestBody = typeof init?.body === "string" ? init.body : null;
  writeFileSync(
    path.join(LOG_DIR, fileName),
    JSON.stringify(
      {
        method,
        url: url.toString(),
        requestBody: requestBody === null ? null : parseJsonOrText(requestBody),
        status: response.status,
        body: parseJsonOrText(text),
      },
      null,
      2,
    ),
  );
  return response;
}

type TurnResult = { status: AutumnTaskStatus; seconds: number };

async function watchTurn(
  client: AutumnClient,
  taskId: string,
  label: string,
  creditsAtStart: number,
  maxCredits: number,
): Promise<TurnResult> {
  const startedAt = Date.now();
  let lastLine = "";
  let cursor: string | null = null;
  let rowsRead = 0;

  for (;;) {
    const seconds = Math.round((Date.now() - startedAt) / 1000);
    const state = await client.getState(taskId);
    if (state.err) {
      if (state.val instanceof AutumnRateLimitedError) {
        await sleep(state.val.retryAfterSeconds * 1000);
        continue;
      }
      fail(`getState: ${describeFailure(state.val)}`);
    }

    const status = state.val;
    const message = (status.message ?? "").replace(/\s+/g, " ").slice(0, 90);
    const line = `${status.state} done=${String(status.done)} rows=${String(status.rows)} credits=${String(status.creditsUsed)} "${message}"`;
    if (line !== lastLine) {
      console.log(`[${label} +${String(seconds)}s] ${line}`);
      lastLine = line;
    }

    if (status.rows > rowsRead) {
      const page = await client.getRows(taskId, cursor);
      if (page.err) {
        fail(`getRows while running: ${describeFailure(page.val)}`);
      }
      console.log(
        `[${label} +${String(seconds)}s] read ${String(page.val.rows.length)} new rows while state=${status.state} (cursor ${cursor ?? "null"} -> ${page.val.nextCursor})`,
      );
      rowsRead += page.val.rows.length;
      cursor = page.val.nextCursor;
    }

    if (status.done) {
      return { status, seconds };
    }

    const spent = status.creditsUsed - creditsAtStart;
    const tooLong = Date.now() - startedAt > TURN_TIMEOUT_MS;
    if (spent > maxCredits || tooLong) {
      const stopped = await client.stopTask(taskId);
      const outcome = stopped.err ? describeFailure(stopped.val) : "stopped";
      fail(
        `${label} ran away (spent ${String(spent)} credits in ${String(seconds)}s). stopTask: ${outcome}`,
      );
    }

    await sleep(POLL_MS);
  }
}

async function readAllRows(
  client: AutumnClient,
  taskId: string,
): Promise<AutumnRow[]> {
  const page = await client.getRows(taskId, null);
  if (page.err) {
    fail(`getRows: ${describeFailure(page.val)}`);
  }
  return page.val.rows;
}

function describeRows(rows: AutumnRow[]): void {
  const columns = new Set<string>();
  let cells = 0;
  let cellsWithSource = 0;
  for (const row of rows) {
    for (const [column, value] of Object.entries(row.cells)) {
      columns.add(column);
      if (value === null) {
        continue;
      }
      cells += 1;
      if (row.sources[column] !== null && row.sources[column] !== undefined) {
        cellsWithSource += 1;
      }
    }
  }
  console.log(`columns: ${[...columns].join(", ")}`);
  console.log(
    `filled cells with a source URL from Autumn: ${String(cellsWithSource)} of ${String(cells)}`,
  );
  console.log(`row ids: ${rows.map((row) => row.rowId).join(", ")}`);
}

async function printStoredSchema(
  apiKey: string,
  taskId: string,
): Promise<void> {
  const response = await recordingFetch(
    `https://api.autumn.ai/task/${taskId}/outputs`,
    { headers: { "X-API-Key": apiKey } },
  );
  const body: unknown = await response.json();
  console.log(`stored output: ${JSON.stringify(body).slice(0, 1500)}`);
}

async function main(): Promise<void> {
  const apiKey = process.env.AUTUMN_API_KEY;
  if (apiKey === undefined || apiKey === "") {
    fail("AUTUMN_API_KEY is not set.");
  }

  const versionFlag = readFlag("version") ?? "magpie";
  const version = VERSIONS.find((name) => name === versionFlag);
  if (version === undefined) {
    fail(`--version must be one of ${VERSIONS.join(", ")}.`);
  }
  const rowTarget = Number(readFlag("rows") ?? "3");
  const maxCredits = Number(readFlag("max-credits") ?? "60");
  const existingTaskId = readFlag("task");
  const skipPastJobs = readFlag("skip-past-jobs") !== null;
  const audience = readFlag("with-audience") === null ? [] : AUDIENCE;
  const expectedKeys = audience.map((member) => toLookupKey(member));

  mkdirSync(LOG_DIR, { recursive: true });
  const client = createHttpAutumnClient({
    apiKey,
    version,
    fetchFn: recordingFetch,
  });

  const before = await client.getCredits();
  if (before.err) {
    fail(`getCredits: ${describeFailure(before.val)}`);
  }
  console.log(`credits before: ${JSON.stringify(before.val)}`);

  let taskId = existingTaskId;
  if (taskId === null) {
    const task = buildMapResearch({
      links: CREATOR_LINKS,
      audience,
      maxConnections: rowTarget,
    });
    const started = await client.startTask(task);
    if (started.err) {
      fail(`startTask: ${describeFailure(started.val)}`);
    }
    taskId = started.val.taskId;
    console.log(
      `started task ${taskId} on ${version}, asking for ${String(task.targetCount)} rows and columns ${task.schemaOrder.join(", ")}`,
    );
  } else {
    console.log(`picking up task ${taskId}`);
  }

  await printStoredSchema(apiKey, taskId);

  const research = await watchTurn(client, taskId, "map", 0, maxCredits);
  console.log(
    `map research ended: ${research.status.state} after ${String(research.seconds)}s, ${String(research.status.creditsUsed)} credits, error=${research.status.error ?? "none"}`,
  );

  const rows = await readAllRows(client, taskId);
  describeRows(rows);
  let peopleCount = 0;
  for (const row of rows) {
    const parsed = parseMapResearchRow(row);
    if (parsed.err) {
      console.log(`row ${row.rowId} skipped: ${parsed.val.reason}`);
      continue;
    }
    peopleCount += 1;
    const person = parsed.val.person;
    const lookupKey = parsed.val.lookupKey;
    if (lookupKey !== null) {
      console.log(
        `lookup row: key ${lookupKey} | matches a key we sent: ${String(expectedKeys.includes(lookupKey))}`,
      );
    }
    const labels = person.sources.map((source) => source.label).join("+");
    const company = person.affiliations[0]?.entityName ?? "no company";
    const companySource = person.affiliations[0]?.sourceUrl ?? "no source";
    console.log(
      `person: ${shorten(person.name)} | ${person.relation ?? "no relation"} | ${person.currentRole ?? "no role"} at ${company} (${companySource}) | sources ${labels} | links ${String(person.profileLinks.length)} | key ${person.identityKey.startsWith("name:") ? "name" : person.identityKey}`,
    );
  }
  console.log(
    `parsed people: ${String(peopleCount)} of ${String(rows.length)} rows`,
  );

  if (!skipPastJobs && research.status.state === "completed") {
    const continued = await client.continueTask(taskId, buildPastJobs());
    if (continued.err) {
      fail(`continueTask: ${describeFailure(continued.val)}`);
    }
    console.log(
      `continue sent. Task id to poll: ${continued.val.taskId} (same id: ${String(continued.val.taskId === taskId)})`,
    );

    const pastJobs = await watchTurn(
      client,
      continued.val.taskId,
      "past jobs",
      research.status.creditsUsed,
      maxCredits,
    );
    console.log(
      `past jobs ended: ${pastJobs.status.state} after ${String(pastJobs.seconds)}s, ${String(pastJobs.status.creditsUsed)} credits in total, error=${pastJobs.status.error ?? "none"}`,
    );

    const rowsAfter = await readAllRows(client, continued.val.taskId);
    describeRows(rowsAfter);
    let pastJobCount = 0;
    for (const row of rowsAfter) {
      const person = parseMapResearchRow(row);
      const jobs = parsePastJobsRow(row);
      if (person.err || jobs.err) {
        console.log(`row ${row.rowId} skipped after the follow-up`);
        continue;
      }
      pastJobCount += jobs.val.affiliations.length;
      const sameKey = person.val.person.identityKey === jobs.val.identityKey;
      const employers = jobs.val.affiliations
        .map(
          (job) =>
            `${job.entityName} (${job.role ?? "no role"}, ${job.sourceUrl ?? "no source"})`,
        )
        .join("; ");
      console.log(
        `past jobs: ${shorten(person.val.person.name)} | same key ${String(sameKey)} | ${employers === "" ? "none" : employers}`,
      );
    }
    console.log(
      `past employers parsed: ${String(pastJobCount)} across ${String(rowsAfter.length)} rows`,
    );
  }

  const after = await client.getCredits();
  if (after.err) {
    fail(`getCredits: ${describeFailure(after.val)}`);
  }
  console.log(`credits after: ${JSON.stringify(after.val)}`);
  console.log(
    `spent this run: ${String(after.val.used - before.val.used)} credits. Task id: ${taskId}`,
  );
}

main().catch((cause: unknown) => {
  console.error(cause);
  process.exit(1);
});
