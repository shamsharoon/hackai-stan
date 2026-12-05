import { Resend } from "resend";
import { Err, Ok, type Result } from "ts-results";

import { APP_NAME } from "@/config/choices";
import { env } from "@/env";
import { AppError, NotConnectedError } from "@/server/errors";

export type EmailStatus = "connected" | "fake" | "not_connected";

export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  // Resend drops a second send with the same key for 24 hours. Use "<event>/<id>".
  idempotencyKey: string;
};

export class EmailSendFailed extends AppError {
  constructor(cause: unknown) {
    super("EMAIL_SEND_FAILED", 502, "The email could not be sent.", cause);
  }
}

// The fake wins over a real key, so a test run can never send real email.
export function emailStatus(): EmailStatus {
  if (env.EMAIL_FAKE === "1") {
    return "fake";
  }
  if (env.RESEND_API_KEY !== undefined) {
    return "connected";
  }
  return "not_connected";
}

export async function sendEmail(
  message: EmailMessage,
): Promise<Result<void, NotConnectedError | EmailSendFailed>> {
  if (env.EMAIL_FAKE === "1") {
    console.log(`[fake email] ${message.to} ${message.subject}`);
    return Ok.EMPTY;
  }
  if (env.RESEND_API_KEY === undefined) {
    return Err(new NotConnectedError("resend"));
  }

  const resend = new Resend(env.RESEND_API_KEY);
  // Until a sending domain is verified, Resend only accepts its own test sender.
  const from = env.EMAIL_FROM ?? `${APP_NAME} <onboarding@resend.dev>`;

  try {
    const { error } = await resend.emails.send(
      {
        from,
        to: message.to,
        subject: message.subject,
        text: message.text,
      },
      { idempotencyKey: message.idempotencyKey },
    );
    if (error !== null) {
      return Err(new EmailSendFailed(error));
    }

    return Ok.EMPTY;
  } catch (cause) {
    // The SDK reports API errors in its result. This catches a dropped connection.
    return Err(new EmailSendFailed(cause));
  }
}
