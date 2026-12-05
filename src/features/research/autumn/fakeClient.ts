import { deflateRawSync, inflateRawSync } from "node:zlib";

import { Err, Ok, type Result } from "ts-results";
import { z } from "zod";

import { toEntityKey } from "@/features/maps/keys";

import { DEMO_AUDIENCE_RESEARCH } from "../../../../prisma/seed-data/demo-audience-research";
import { CONNECTIONS } from "../../../../prisma/seed-data/demo-connections";
import type { AutumnClient, AutumnRow, AutumnTaskStatus } from "./client";
import { AutumnError } from "./errors";
import { toAutumnRow, type RawAutumnRow } from "./rows";
import { readTaskInput, taskInputSchema, type TaskInput } from "./tasks";

const DEFAULT_TURN_MS = 6_000;
const QUEUED_SHARE = 0.05;
const CREDITS_TO_START = 2;
const CREDITS_PER_ROW = 3;
const CREDITS_PER_PAST_JOBS_ROW = 3;
const ID_PREFIX = "fake_";
const FAILING_LINK_MARK = "autumn-fails";
const FAILS_AT_SHARE = 0.5;

export type FakeAutumnOptions = {
  now?: () => number;
  turnMs?: number;
};

const fakeTaskSchema = z.object({
  input: taskInputSchema,
  turn: z.enum(["first", "past_jobs"]),
  startedAt: z.number(),
});
type FakeTask = z.infer<typeof fakeTaskSchema>;

type Cells = Record<string, string | null>;

type FakeRow = {
  cells: Cells;
  pastJobs: Cells;
  working: string;
};

function unknownTask(taskId: string): AutumnError {
  return new AutumnError(taskId, "The fake Autumn does not know this task.", {
    apiCode: "task_not_found",
  });
}

function encodeTask(task: FakeTask): string {
  const packed = deflateRawSync(JSON.stringify(task)).toString("base64url");
  return `${ID_PREFIX}${packed}`;
}

function decodeTask(taskId: string): Result<FakeTask, AutumnError> {
  if (!taskId.startsWith(ID_PREFIX)) {
    return Err(unknownTask(taskId));
  }

  let json: unknown;
  try {
    const packed = Buffer.from(taskId.slice(ID_PREFIX.length), "base64url");
    json = JSON.parse(inflateRawSync(packed).toString("utf8"));
  } catch {
    return Err(unknownTask(taskId));
  }

  const task = fakeTaskSchema.safeParse(json);
  if (!task.success) {
    return Err(unknownTask(taskId));
  }
  return Ok(task.data);
}

function hashOf(text: string): number {
  let hash = 0;
  for (const char of text) {
    hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % 1_000_003;
  }
  return hash;
}

function pick<Item>(items: [Item, ...Item[]], key: string): Item {
  return items[hashOf(key) % items.length] ?? items[0];
}

function slugOf(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function profileUrlOf(name: string): string {
  return `https://example.com/people/${slugOf(name)}`;
}

function withoutProtocol(url: string): string {
  return url
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/+$/, "");
}

function pastJobCells(
  jobs: { company: string; role: string | null }[],
  sourceUrl: string,
): Cells {
  const cells: Cells = {};
  for (const slot of [1, 2, 3]) {
    const job = jobs[slot - 1];
    const suffix = String(slot);
    cells[`past_company_${suffix}`] = job?.company ?? null;
    cells[`past_role_${suffix}`] = job?.role ?? null;
    cells[`past_source_url_${suffix}`] = job === undefined ? null : sourceUrl;
  }
  return cells;
}

const MADE_UP_JOBS: [
  { role: string; company: string },
  ...{ role: string; company: string }[],
] = [
  { role: "Operations Manager", company: "Northwind Labs" },
  { role: "Account Executive", company: "Bluejay Studio" },
  { role: "Nurse Practitioner", company: "Kestrel Health" },
  { role: "Marketing Coordinator", company: "Harbor and Pine" },
  { role: "Data Analyst", company: "Lumen Robotics" },
  { role: "Producer", company: "Tidewater Media" },
];

type MapResearchInput = Extract<TaskInput, { job: "map_research" }>;
type SecondHopInput = Extract<TaskInput, { job: "second_hop" }>;
type GrowInput = Extract<TaskInput, { job: "grow" }>;

function connectionRows(): FakeRow[] {
  const rows: FakeRow[] = [];
  for (const connection of CONNECTIONS) {
    const hasCompany = connection.company !== "Not found";
    const pastJobs = [];
    for (const company of connection.before) {
      pastJobs.push({ company, role: null });
    }

    rows.push({
      cells: {
        name: connection.name,
        lookup_key: null,
        relation: `Collabed on ${connection.via}`,
        shared_context: connection.via,
        connection_source_url: connection.source,
        current_role: null,
        current_company: hasCompany ? connection.company : null,
        current_company_source_url: hasCompany ? connection.source : null,
        linkedin_url: null,
        profile_url: null,
      },
      pastJobs: pastJobCells(pastJobs, connection.source),
      working: `Reading ${withoutProtocol(connection.source)}`,
    });
  }
  return rows;
}

function audienceRows(audience: MapResearchInput["audience"]): FakeRow[] {
  const rows: FakeRow[] = [];
  for (const [index, member] of audience.entries()) {
    const email = member.email?.toLowerCase() ?? null;
    const canned = email === null ? undefined : DEMO_AUDIENCE_RESEARCH[email];
    const profileUrl = profileUrlOf(member.name);

    let role: string | null;
    let company: string | null = null;
    const pastJobs = [];
    if (canned === undefined) {
      const job = pick(MADE_UP_JOBS, member.lookup_key);
      role = job.role;
      company = job.company;
    } else {
      role = canned.currentRole;
      for (const affiliation of canned.affiliations) {
        if (affiliation.kind === "NOW") {
          company = affiliation.entityName;
        }
        if (affiliation.kind === "BEFORE") {
          pastJobs.push({
            company: affiliation.entityName,
            role: affiliation.role,
          });
        }
      }
    }

    rows.push({
      cells: {
        name: member.name,
        lookup_key: member.lookup_key,
        relation: null,
        shared_context: null,
        connection_source_url: null,
        current_role: role,
        current_company: company,
        current_company_source_url: company === null ? null : profileUrl,
        linkedin_url: null,
        profile_url: profileUrl,
      },
      pastJobs: pastJobCells(pastJobs, profileUrl),
      working: `Looking up ${String(index + 1)} of ${String(audience.length)} audience members`,
    });
  }
  return rows;
}

function mapResearchRows(input: MapResearchInput): FakeRow[] {
  const fromLinks = input.creator_links.length > 0 ? connectionRows() : [];
  return [...fromLinks, ...audienceRows(input.audience)];
}

const MADE_UP_NAMES: [string, ...string[]] = [
  "Jordan A.",
  "Sam K.",
  "Riley T.",
  "Morgan P.",
];

function secondHopRows(input: SecondHopInput): FakeRow[] {
  const first = input.connections[0];
  if (input.target.toLowerCase().includes("nowhere") || first === undefined) {
    return [];
  }

  const isFigma = toEntityKey(input.target) === "figma";
  const name = isFigma ? "Lee R." : pick(MADE_UP_NAMES, input.target);
  const through = isFigma ? "Kaibo H." : first.name;
  const sharedContext = isFigma
    ? "Shopify"
    : (first.company ?? "A past project");
  const profileUrl = profileUrlOf(name);

  return [
    {
      cells: {
        name,
        through,
        relation: "Former coworker",
        shared_context: sharedContext,
        connection_source_url: profileUrl,
        company: input.target,
        role: isFigma ? "Product Designer" : "Partnerships Manager",
        status: "current",
        company_source_url: profileUrl,
        linkedin_url: null,
        profile_url: profileUrl,
      },
      pastJobs: {},
      working: `Checking who ${through} knows at ${input.target}`,
    },
  ];
}

function growRows(input: GrowInput): FakeRow[] {
  const niche = input.niche ?? "small creators";
  const people = [
    {
      name: "Maya Okafor",
      role: "Creator and podcast host",
      company: "The Launch Hour",
      why: `Hosts a show for ${niche} and replies to most comments.`,
      action: "Comment on Maya's latest episode",
      reply_kind: "comment",
    },
    {
      name: "Daniel Reyes",
      role: "Partnerships Manager",
      company: input.target,
      why: `Works on creator partnerships at ${input.target} and posts about them every week.`,
      action: "Reply to his post about what brands look for in creators",
      reply_kind: "comment",
    },
    {
      name: "Amara Singh",
      role: "Newsletter writer",
      company: "Small Shop Weekly",
      why: `Writes about ${niche} and features a reader every issue.`,
      action: "Email her a short note about her last issue",
      reply_kind: "email",
    },
  ];

  const rows: FakeRow[] = [];
  for (const person of people) {
    const slug = slugOf(person.name);
    rows.push({
      cells: {
        ...person,
        action_url: `https://example.com/posts/${slug}-latest`,
        profile_url: profileUrlOf(person.name),
        linkedin_url: null,
      },
      pastJobs: {},
      working: `Finding people close to ${input.target}`,
    });
  }
  return rows;
}

function rowsFor(input: TaskInput): FakeRow[] {
  if (input.job === "map_research") {
    return mapResearchRows(input);
  }
  if (input.job === "second_hop") {
    return secondHopRows(input);
  }
  return growRows(input);
}

type RowStage = "draft" | "saved" | "with_past_jobs";

function cellsAt(row: FakeRow, stage: RowStage): Cells {
  if (stage === "with_past_jobs") {
    return { ...row.cells, ...row.pastJobs };
  }
  if (stage === "draft" && row.cells.lookup_key !== undefined) {
    return { ...row.cells, lookup_key: null };
  }
  return row.cells;
}

function toRawRow(row: FakeRow, stage: RowStage): RawAutumnRow {
  const raw: RawAutumnRow = {};
  for (const [column, value] of Object.entries(cellsAt(row, stage))) {
    if (value === null) {
      raw[column] = { value: null, reasoning: "Nothing public was found." };
      continue;
    }
    const sourceId = hashOf(`${row.working}:${column}`).toString(16).slice(-5);
    raw[column] = { value, source_id: sourceId };
  }
  return raw;
}

type Progress = {
  share: number;
  rows: FakeRow[];
  saved: number;
  finished: number;
};

function stageOf(
  task: FakeTask,
  progress: Progress,
  position: number,
): RowStage {
  if (task.turn === "past_jobs") {
    return position < progress.finished ? "with_past_jobs" : "saved";
  }
  const isNewest = position === progress.saved - 1;
  return progress.share < 1 && isNewest ? "draft" : "saved";
}

function failsMidRun(task: FakeTask): boolean {
  if (task.turn !== "first" || task.input.job !== "map_research") {
    return false;
  }
  return task.input.creator_links.some((link) =>
    link.includes(FAILING_LINK_MARK),
  );
}

export function createFakeAutumnClient(
  options: FakeAutumnOptions = {},
): AutumnClient {
  const now = options.now ?? Date.now;
  const turnMs = options.turnMs ?? DEFAULT_TURN_MS;

  function progressOf(task: FakeTask): Progress {
    const elapsed = now() - task.startedAt;
    const lastShare = failsMidRun(task) ? FAILS_AT_SHARE : 1;
    const share = Math.min(lastShare, Math.max(0, elapsed / turnMs));
    const rows = rowsFor(task.input);
    const finished = Math.floor(share * rows.length);
    const saved = task.turn === "first" ? finished : rows.length;
    return { share, rows, saved, finished };
  }

  function statusOf(task: FakeTask): AutumnTaskStatus {
    const progress = progressOf(task);
    const total = progress.rows.length;
    const firstTurnCredits = CREDITS_TO_START + total * CREDITS_PER_ROW;
    const creditsUsed =
      task.turn === "first"
        ? Math.round(progress.share * firstTurnCredits)
        : firstTurnCredits +
          Math.round(progress.share * total * CREDITS_PER_PAST_JOBS_ROW);
    const status = {
      rows: progress.saved,
      creditsUsed,
      error: null,
      errorCode: null,
    };

    if (failsMidRun(task) && progress.share >= FAILS_AT_SHARE) {
      return {
        ...status,
        state: "failed",
        done: true,
        message: null,
        error: "The account has no credits left.",
        errorCode: "out_of_credits",
      };
    }
    if (progress.share >= 1) {
      const message =
        task.turn === "first"
          ? `Done. ${String(total)} people found.`
          : `Done. Past jobs added for ${String(total)} people.`;
      return { ...status, state: "completed", done: true, message };
    }
    if (progress.share < QUEUED_SHARE) {
      return {
        ...status,
        state: "queued",
        done: false,
        message: "Waiting to start",
      };
    }

    const next = progress.rows[progress.finished];
    const message =
      task.turn === "past_jobs"
        ? `Adding past jobs for ${String(progress.finished + 1)} of ${String(total)} people`
        : (next?.working ?? "Searching public sources");
    return { ...status, state: "working", done: false, message };
  }

  return {
    startTask(input) {
      const taskInput = readTaskInput(input.prompt);
      if (taskInput === null) {
        return Promise.resolve(
          Err(
            new AutumnError(
              input.prompt,
              "The fake Autumn only answers tasks built in tasks.ts.",
            ),
          ),
        );
      }

      const taskId = encodeTask({
        input: taskInput,
        turn: "first",
        startedAt: now(),
      });
      return Promise.resolve(Ok({ taskId }));
    },

    continueTask(taskId) {
      const task = decodeTask(taskId);
      if (task.err) {
        return Promise.resolve(Err(task.val));
      }
      if (task.val.input.job !== "map_research") {
        return Promise.resolve(
          Err(
            new AutumnError(
              taskId,
              "The fake Autumn only continues a map research task.",
            ),
          ),
        );
      }
      const continued = encodeTask({
        input: task.val.input,
        turn: "past_jobs",
        startedAt: Math.max(now(), task.val.startedAt + turnMs),
      });
      return Promise.resolve(Ok({ taskId: continued }));
    },

    getState(taskId) {
      const task = decodeTask(taskId);
      if (task.err) {
        return Promise.resolve(Err(task.val));
      }
      return Promise.resolve(Ok(statusOf(task.val)));
    },

    getRows(taskId, cursor) {
      const task = decodeTask(taskId);
      if (task.err) {
        return Promise.resolve(Err(task.val));
      }

      const progress = progressOf(task.val);
      const parsedCursor = Number(cursor ?? "0");
      const isOffset = Number.isInteger(parsedCursor) && parsedCursor >= 0;
      const offset = isOffset ? parsedCursor : 0;

      const rows: AutumnRow[] = [];
      for (let position = offset; position < progress.saved; position += 1) {
        const row = progress.rows[position];
        if (row === undefined) {
          break;
        }
        rows.push(
          toAutumnRow(
            toRawRow(row, stageOf(task.val, progress, position)),
            position,
          ),
        );
      }

      return Promise.resolve(
        Ok({ rows, nextCursor: String(offset + rows.length) }),
      );
    },

    stopTask(taskId) {
      const task = decodeTask(taskId);
      if (task.err) {
        return Promise.resolve(Err(task.val));
      }
      return Promise.resolve(Ok.EMPTY);
    },

    getCredits() {
      return Promise.resolve(Ok({ remaining: 5_000, used: 200, total: 5_200 }));
    },
  };
}
