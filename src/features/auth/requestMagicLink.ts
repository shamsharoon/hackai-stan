import { Err, Ok, type Result } from "ts-results";

import { APP_NAME } from "@/config/choices";
import { DB_UTILS } from "@/features/auth/db/dbUtils";
import {
  createToken,
  MAGIC_LINK_MINUTES,
  minutesFromNow,
} from "@/features/auth/tokens";
import type { MagicLinkDelivery } from "@/features/auth/types";
import {
  emailStatus,
  sendEmail,
  type EmailSendFailed,
} from "@/features/email/sendEmail";
import type { DBError, NotConnectedError } from "@/server/errors";

export async function requestMagicLink(input: {
  email: string;
  origin: string;
}): Promise<
  Result<
    { delivery: MagicLinkDelivery },
    DBError | NotConnectedError | EmailSendFailed
  >
> {
  const { token, tokenHash } = createToken();
  const saved = await DB_UTILS.createMagicLinkToken({
    email: input.email,
    tokenHash,
    expiresAt: minutesFromNow(MAGIC_LINK_MINUTES),
  });
  if (saved.err) {
    return Err(saved.val);
  }

  const url = `${input.origin}/auth/callback?token=${token}`;
  const status = emailStatus();

  // Without Resend the link goes to the server log. The browser tests read this line.
  if (status !== "connected") {
    console.log(`[dev sign-in] ${input.email} ${url}`);
  }
  if (status === "not_connected") {
    return Ok({ delivery: "log" });
  }

  const sent = await sendEmail({
    to: input.email,
    subject: `Sign in to ${APP_NAME}`,
    text: `Open this link to sign in to ${APP_NAME}. It works once, for ${String(MAGIC_LINK_MINUTES)} minutes.\n\n${url}`,
    idempotencyKey: `magic-link/${tokenHash}`,
  });
  if (sent.err) {
    return Err(sent.val);
  }

  if (status === "fake") {
    return Ok({ delivery: "log" });
  }
  return Ok({ delivery: "email" });
}
