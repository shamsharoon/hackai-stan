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

export type AutumnStatus = "connected" | "fake" | "not_connected";

export type AutumnTaskState =
  "queued" | "working" | "needs_input" | "completed" | "failed" | "canceled";

export type AutumnTaskStatus = {
  state: AutumnTaskState;
  done: boolean;
  message: string | null;
  rows: number;
  creditsUsed: number;
  error: string | null;
  errorCode: string | null;
};

export type AutumnCellValue = string | string[] | number | boolean | null;

export type AutumnRow = {
  rowId: string;
  cells: Record<string, AutumnCellValue>;
  sources: Record<string, string | null>;
};

export type AutumnRowsPage = {
  rows: AutumnRow[];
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
  continueTask(
    taskId: string,
    message: string,
  ): Promise<Result<{ taskId: string }, AutumnFailure>>;
  getState(taskId: string): Promise<Result<AutumnTaskStatus, AutumnFailure>>;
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
