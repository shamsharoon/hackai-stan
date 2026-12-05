import { Err, Ok, type Result } from "ts-results";

import { DB_UTILS } from "@/features/auth/db/dbUtils";
import {
  createToken,
  hashToken,
  minutesFromNow,
  SESSION_DAYS,
} from "@/features/auth/tokens";
import type { Viewer } from "@/features/auth/types";
import type { DBError, UnauthorizedError } from "@/server/errors";

export type NewSession = {
  viewer: Viewer;
  sessionToken: string;
  expiresAt: Date;
};

// Trades a magic-link token for a session. The token works once.
export async function completeSignIn(
  magicLinkToken: string,
): Promise<Result<NewSession, DBError | UnauthorizedError>> {
  const consumed = await DB_UTILS.consumeMagicLinkToken(
    hashToken(magicLinkToken),
    new Date(),
  );
  if (consumed.err) {
    return Err(consumed.val);
  }

  const user = await DB_UTILS.upsertUserByEmail(consumed.val.email);
  if (user.err) {
    return Err(user.val);
  }

  const session = createToken();
  const expiresAt = minutesFromNow(SESSION_DAYS * 24 * 60);
  const saved = await DB_UTILS.createSession({
    userId: user.val.id,
    tokenHash: session.tokenHash,
    expiresAt,
  });
  if (saved.err) {
    return Err(saved.val);
  }

  return Ok({ viewer: user.val, sessionToken: session.token, expiresAt });
}
