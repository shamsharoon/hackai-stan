import { Err, type Result } from "ts-results";

import { env } from "@/env";
import { AppError, NotConnectedError } from "@/server/errors";

// The contract for Autumn, the research service. There are three choices by env:
// the real HTTP client (AUTUMN_API_KEY), a fake for browser tests (AUTUMN_FAKE=1),
// or not connected. Callers only ever see this type.

export type AutumnStatus = "connected" | "fake" | "not_connected";

export type AutumnTaskState =
  | "submitted"
  | "working"
  | "input-required"
  | "completed"
  | "failed"
  | "canceled";

export type AutumnTaskStatus = {
  state: AutumnTaskState;
  done: boolean;
  // What Autumn is doing right now, for the progress screen.
  message: string | null;
  // Rows found so far.
  rows: number;
  creditsUsed: number;
  error: string | null;
};

// One cell of a result row. Autumn gives each value the page it came from.
export type AutumnCell = {
  value: unknown;
  sourceUrl: string | null;
};

// Keyed by the column names asked for in the task's schema.
export type AutumnRow = Record<string, AutumnCell>;

export type AutumnRowsPage = {
  rows: AutumnRow[];
  // Pass this back to read the next page. Null when there is nothing newer yet.
  nextCursor: string | null;
};

export type AutumnStartInput = {
  prompt: string;
  // JSON Schema for one output row.
  schema: Record<string, unknown>;
  targetCount: number;
};

export class AutumnError extends AppError {
  constructor(cause: unknown, message = "Autumn could not finish the request.") {
    super("AUTUMN_FAILED", 502, message, cause);
  }
}

export type AutumnClient = {
  startTask(
    input: AutumnStartInput,
  ): Promise<Result<{ taskId: string }, AutumnError>>;
  // Sends a follow-up on the same task, for example to add past jobs.
  continueTask(
    taskId: string,
    message: string,
  ): Promise<Result<void, AutumnError>>;
  getState(taskId: string): Promise<Result<AutumnTaskStatus, AutumnError>>;
  // Rows are readable while the task is still running.
  getRows(
    taskId: string,
    cursor: string | null,
  ): Promise<Result<AutumnRowsPage, AutumnError>>;
  getCredits(): Promise<Result<{ balance: number }, AutumnError>>;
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

// Stub: the real and fake clients are not built yet, so every caller gets the
// not-connected error. Branch on autumnStatus() here when they exist.
export function getAutumnClient(): Result<AutumnClient, NotConnectedError> {
  return Err(new NotConnectedError("autumn"));
}
