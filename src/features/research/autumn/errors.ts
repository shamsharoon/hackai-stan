import { AppError, type NotConnectedError } from "@/server/errors";

// Failures from Autumn, the research service. Callers branch on the class:
// out of credits and rate limited need their own message, the rest are generic.

export class AutumnError extends AppError {
  // Autumn's own stable code ("task_not_found", "invalid_request"), when it sent one.
  readonly apiCode: string | null;
  // True when sending the same request again later can work.
  readonly retryable: boolean;

  constructor(
    cause: unknown,
    message = "Autumn could not finish the request.",
    details: { apiCode?: string | null; retryable?: boolean } = {},
    code = "AUTUMN_FAILED",
    status = 502,
  ) {
    super(code, status, message, cause);
    this.apiCode = details.apiCode ?? null;
    this.retryable = details.retryable ?? false;
  }
}

export class AutumnOutOfCreditsError extends AutumnError {
  constructor(cause: unknown) {
    super(
      cause,
      "Autumn is out of credits.",
      { apiCode: "out_of_credits", retryable: false },
      "AUTUMN_OUT_OF_CREDITS",
      402,
    );
  }
}

export class AutumnRateLimitedError extends AutumnError {
  readonly retryAfterSeconds: number;

  constructor(cause: unknown, retryAfterSeconds: number) {
    super(
      cause,
      "Autumn is busy. Try again in a moment.",
      { apiCode: "rate_limited", retryable: true },
      "AUTUMN_RATE_LIMITED",
      429,
    );
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

// What every client method can fail with. A rejected key reads as not connected.
export type AutumnFailure = AutumnError | NotConnectedError;
