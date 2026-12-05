import { AppError, type NotConnectedError } from "@/server/errors";

export class AutumnError extends AppError {
  readonly apiCode: string | null;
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

export type AutumnFailure = AutumnError | NotConnectedError;
