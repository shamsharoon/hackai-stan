import { Err, Ok, type Result } from "ts-results";
import { z } from "zod";

import { NotConnectedError } from "@/server/errors";

import type {
  AutumnClient,
  AutumnRow,
  AutumnStartInput,
  AutumnTaskState,
} from "./client";
import {
  AutumnError,
  AutumnOutOfCreditsError,
  AutumnRateLimitedError,
  type AutumnFailure,
} from "./errors";
import { rawRowSchema, toAutumnRow } from "./rows";

// The real Autumn client. Every reply is checked with Zod before the app sees it.
// API reference: https://api.autumn.ai/openapi.json

const BASE_URL = "https://api.autumn.ai";
const REQUEST_TIMEOUT_MS = 30_000;
const ROWS_PER_PAGE = 100;
const MAX_PAGES_PER_READ = 50;
const DEFAULT_RETRY_AFTER_SECONDS = 5;

// Model tiers, most capable first. The tier is fixed when the task starts.
export type AutumnVersion = "ranger" | "scout" | "magpie";
// The cheapest tier got the smoke runs right on 2026-12-05, at about 4 credits
// a row. Scout cost about 7 a row on an earlier 15-person run.
const DEFAULT_VERSION: AutumnVersion = "magpie";

export type HttpAutumnOptions = {
  apiKey: string;
  version?: AutumnVersion;
  // Swapped in by tests and by the smoke script, which records every reply.
  fetchFn?: typeof fetch;
};

const STATE_NAMES: Record<string, AutumnTaskState> = {
  submitted: "queued",
  working: "working",
  "input-required": "needs_input",
  completed: "completed",
  failed: "failed",
  canceled: "canceled",
};

const taskSchema = z.looseObject({ task_id: z.string() });

const taskStateSchema = z.looseObject({
  state: z.string(),
  done: z.boolean(),
  message: z.string().nullish(),
  stage: z.string().nullish(),
  progress: z.looseObject({ rows: z.number().nullish() }).nullish(),
  credits_used: z.number().nullish(),
  error: z
    .looseObject({
      code: z.string().optional(),
      message: z.string().optional(),
    })
    .nullish(),
});

const outputSchema = z.looseObject({
  rows: z.array(rawRowSchema),
  offset: z.number().default(0),
  _next_cursor: z.string().nullish(),
});

const creditsSchema = z.looseObject({
  credits_remaining: z.number().nullish(),
  credits_used: z.number().nullish(),
  credits_total: z.number().nullish(),
});

const errorBodySchema = z.looseObject({
  error: z.string(),
  retryable: z.boolean().optional(),
  retry_after: z.number().nullish(),
});

function toFailure(
  status: number,
  body: unknown,
  retryAfterHeader: string | null,
): AutumnFailure {
  const parsed = errorBodySchema.safeParse(body);
  const apiCode = parsed.success ? parsed.data.error : null;
  const cause = { status, body };

  if (status === 401) {
    return new NotConnectedError("autumn");
  }
  if (status === 402 || apiCode === "out_of_credits") {
    return new AutumnOutOfCreditsError(cause);
  }
  if (status === 429) {
    const fromBody = parsed.success ? parsed.data.retry_after : null;
    const fromHeader = Number(retryAfterHeader);
    const seconds =
      fromBody ??
      (retryAfterHeader !== null && Number.isFinite(fromHeader)
        ? fromHeader
        : DEFAULT_RETRY_AFTER_SECONDS);
    return new AutumnRateLimitedError(cause, seconds);
  }

  const retryable = parsed.success ? (parsed.data.retryable ?? false) : false;
  return new AutumnError(cause, undefined, { apiCode, retryable });
}

// Autumn often has no message while it works, only a one-word stage.
function toMessage(
  message: string | null | undefined,
  stage: string | null | undefined,
): string | null {
  for (const text of [message, stage]) {
    if (text !== null && text !== undefined && text !== "") {
      return text;
    }
  }
  return null;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export function createHttpAutumnClient(
  options: HttpAutumnOptions,
): AutumnClient {
  const fetchFn = options.fetchFn ?? fetch;
  const version = options.version ?? DEFAULT_VERSION;

  async function request<Schema extends z.ZodType>(
    method: "GET" | "POST",
    path: string,
    body: unknown,
    schema: Schema,
  ): Promise<Result<z.infer<Schema>, AutumnFailure>> {
    const headers: Record<string, string> = { "X-API-Key": options.apiKey };
    const init: RequestInit = {
      method,
      headers,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    };
    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(body);
    }

    let status: number;
    let retryAfter: string | null;
    let text: string;
    try {
      const response = await fetchFn(`${BASE_URL}${path}`, init);
      status = response.status;
      retryAfter = response.headers.get("retry-after");
      text = await response.text();
    } catch (cause) {
      return Err(
        new AutumnError(cause, "Could not reach Autumn.", { retryable: true }),
      );
    }

    const json = parseJson(text);
    if (status < 200 || status >= 300) {
      return Err(toFailure(status, json, retryAfter));
    }

    const parsed = schema.safeParse(json);
    if (!parsed.success) {
      return Err(
        new AutumnError(parsed.error, "Autumn sent a reply we could not read."),
      );
    }
    return Ok(parsed.data);
  }

  return {
    async startTask(input: AutumnStartInput) {
      // The output goes inside `task`. This route skips Autumn's planning turn,
      // so the columns come back exactly as asked.
      const started = await request(
        "POST",
        "/task/start",
        {
          task: {
            brief: input.prompt,
            output: {
              kind: "research",
              schema: input.schema,
              schema_order: input.schemaOrder,
              target_count: input.targetCount,
            },
          },
          clarify: false,
          version,
        },
        taskSchema,
      );
      if (started.err) {
        return Err(started.val);
      }
      return Ok({ taskId: started.val.task_id });
    },

    async continueTask(taskId: string, message: string) {
      const continued = await request(
        "POST",
        `/task/${encodeURIComponent(taskId)}/continue`,
        { message },
        taskSchema,
      );
      if (continued.err) {
        return Err(continued.val);
      }
      return Ok({ taskId: continued.val.task_id });
    },

    async getState(taskId: string) {
      const result = await request(
        "GET",
        `/task/${encodeURIComponent(taskId)}/state`,
        undefined,
        taskStateSchema,
      );
      if (result.err) {
        return Err(result.val);
      }

      const state = STATE_NAMES[result.val.state];
      if (state === undefined) {
        return Err(
          new AutumnError(
            result.val.state,
            "Autumn sent a task state we do not know.",
          ),
        );
      }

      const failure = result.val.error ?? null;
      return Ok({
        state,
        done: result.val.done,
        message: toMessage(result.val.message, result.val.stage),
        rows: result.val.progress?.rows ?? 0,
        creditsUsed: result.val.credits_used ?? 0,
        error:
          failure === null ? null : (failure.message ?? failure.code ?? null),
        errorCode: failure?.code ?? null,
      });
    },

    async getRows(taskId: string, cursor: string | null) {
      const rows: AutumnRow[] = [];
      let nextCursor = cursor ?? "0";

      for (let page = 0; page < MAX_PAGES_PER_READ; page += 1) {
        const query = new URLSearchParams({
          limit: String(ROWS_PER_PAGE),
          cursor: nextCursor,
        });
        const result = await request(
          "GET",
          `/task/${encodeURIComponent(taskId)}/output?${query.toString()}`,
          undefined,
          outputSchema,
        );
        if (result.err) {
          return Err(result.val);
        }

        let position = result.val.offset;
        for (const raw of result.val.rows) {
          rows.push(toAutumnRow(raw, position));
          position += 1;
        }

        // Autumn's cursor is the row offset, and the last page carries none.
        // Returning the offset after the last row lets a later call pick up there.
        nextCursor = String(position);
        const more = result.val._next_cursor ?? null;
        if (more === null) {
          break;
        }
        nextCursor = more;
      }

      return Ok({ rows, nextCursor });
    },

    async stopTask(taskId: string) {
      const stopped = await request(
        "POST",
        `/task/${encodeURIComponent(taskId)}/stop`,
        undefined,
        z.unknown(),
      );
      if (stopped.err) {
        return Err(stopped.val);
      }
      return Ok.EMPTY;
    },

    async getCredits() {
      const credits = await request(
        "GET",
        "/credits",
        undefined,
        creditsSchema,
      );
      if (credits.err) {
        return Err(credits.val);
      }
      return Ok({
        remaining: credits.val.credits_remaining ?? null,
        used: credits.val.credits_used ?? 0,
        total: credits.val.credits_total ?? null,
      });
    },
  };
}
