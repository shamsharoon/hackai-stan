import { Err, Ok, type Result } from "ts-results";

import { env } from "@/env";
import { NotConnectedError } from "@/server/errors";

import type { AutumnFailure } from "./errors";
import { createFakeAutumnClient } from "./fakeClient";
import { createHttpAutumnClient } from "./httpClient";

export {
  AutumnError,
  AutumnOutOfCreditsError,
  AutumnRateLimitedError,
  type AutumnFailure,
} from "./errors";

// The contract for Autumn, the research service. There are three choices by env:
// a fake for browser tests (AUTUMN_FAKE=1), the real HTTP client (AUTUMN_API_KEY),
// or not connected. Callers only ever see this type. Prompts and row parsing
// live in tasks.ts.

export type AutumnStatus = "connected" | "fake" | "not_connected";

export type AutumnTaskState =
  "queued" | "working" | "needs_input" | "completed" | "failed" | "canceled";

export type AutumnTaskStatus = {
  state: AutumnTaskState;
  // True once the current turn has stopped: completed, failed, canceled or needs_input.
  done: boolean;
  // What Autumn is doing right now, for the progress screen.
  message: string | null;
  // Rows saved so far. They are readable with getRows before the turn is done.
  rows: number;
  // Credits the whole task has used so far, across every turn.
  creditsUsed: number;
  // Why the turn failed, in words a person can read.
  error: string | null;
  // Autumn's stable code for the failure, for example "out_of_credits".
  errorCode: string | null;
};

export type AutumnCellValue = string | string[] | number | boolean | null;

// One output row, already flattened. Autumn sends each column as a cell with a
// value and the source behind it.
export type AutumnRow = {
  // Autumn's own row id when it sends one, else the row's position in this
  // read. Positions shift while a task runs, so this is a label, not a key.
  rowId: string;
  // Keyed by column name. Autumn adds columns of its own, so ignore unknown keys.
  cells: Record<string, AutumnCellValue>;
  // The URL behind each cell, when Autumn sent one.
  sources: Record<string, string | null>;
};

export type AutumnRowsPage = {
  rows: AutumnRow[];
  // Pass this back to read only the rows saved after these.
  nextCursor: string;
};

export type AutumnColumnType = "str" | "int" | "float" | "bool" | "url";

// Autumn stores list types as plain text, so a column holds one fact.
export type AutumnSchema = Record<
  string,
  { type: AutumnColumnType; description: string }
>;

export type AutumnStartInput = {
  prompt: string;
  schema: AutumnSchema;
  schemaOrder: string[];
  targetCount: number;
};

export type AutumnCredits = {
  remaining: number | null;
  used: number;
  total: number | null;
};

export type AutumnClient = {
  startTask(
    input: AutumnStartInput,
  ): Promise<Result<{ taskId: string }, AutumnFailure>>;
  // Sends a follow-up turn on the same task, for example to add past jobs.
  // Poll the task id this returns, not the one passed in: Autumn keeps the same
  // id, but the fake returns a new one because its ids carry their own clock.
  continueTask(
    taskId: string,
    message: string,
  ): Promise<Result<{ taskId: string }, AutumnFailure>>;
  getState(taskId: string): Promise<Result<AutumnTaskStatus, AutumnFailure>>;
  // Reads every row saved after `cursor` (null reads from the start). Rows read
  // before the turn is done are drafts: Autumn can still complete, merge or
  // remove them. Save people from a read with a null cursor once `done` is true.
  getRows(
    taskId: string,
    cursor: string | null,
  ): Promise<Result<AutumnRowsPage, AutumnFailure>>;
  stopTask(taskId: string): Promise<Result<void, AutumnFailure>>;
  getCredits(): Promise<Result<AutumnCredits, AutumnFailure>>;
};

export function autumnStatus(): AutumnStatus {
  if (env.AUTUMN_FAKE === "1") {
    return "fake";
  }
  if (env.AUTUMN_API_KEY !== undefined) {
    return "connected";
  }
  return "not_connected";
}

export function getAutumnClient(): Result<AutumnClient, NotConnectedError> {
  if (env.AUTUMN_FAKE === "1") {
    return Ok(createFakeAutumnClient());
  }
  if (env.AUTUMN_API_KEY !== undefined) {
    return Ok(createHttpAutumnClient({ apiKey: env.AUTUMN_API_KEY }));
  }
  return Err(new NotConnectedError("autumn"));
}
