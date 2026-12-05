// Shared errors for expected failures. Each one carries a code, a message that is
// safe to show a user, and an HTTP status. The cause stays on the server.

export type ServiceName = "autumn" | "claude" | "resend";

const SERVICE_LABELS: Record<ServiceName, string> = {
  autumn: "Autumn",
  claude: "Claude",
  resend: "Resend",
};

export class AppError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, status: number, message: string, cause?: unknown) {
    super(message, { cause });
    this.name = new.target.name;
    this.code = code;
    this.status = status;
  }
}

export class DBError extends AppError {
  constructor(cause: unknown, message = "Something went wrong with the data.") {
    super("DB_ERROR", 500, message, cause);
  }
}

export class InputError extends AppError {
  constructor(cause: unknown, message = "Check what you entered.") {
    super("INPUT_ERROR", 400, message, cause);
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Not found.") {
    super("NOT_FOUND", 404, message);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Sign in to continue.") {
    super("UNAUTHORIZED", 401, message);
  }
}

export class NotConnectedError extends AppError {
  readonly service: ServiceName;

  constructor(service: ServiceName) {
    super("NOT_CONNECTED", 503, `${SERVICE_LABELS[service]} not connected`);
    this.service = service;
  }
}

export class NotImplementedError extends AppError {
  constructor(message = "Not built yet.") {
    super("NOT_IMPLEMENTED", 501, message);
  }
}
