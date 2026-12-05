import { Err, Ok, type Result } from "ts-results";

import type { Viewer } from "@/features/auth/types";
import { db } from "@/server/db/client";
import { DBError, UnauthorizedError } from "@/server/errors";

export const DB_UTILS = {
  async createMagicLinkToken(token: {
    email: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<Result<void, DBError>> {
    try {
      await db.magicLinkToken.create({ data: token });
      return Ok.EMPTY;
    } catch (cause) {
      return Err(new DBError(cause));
    }
  },

  // Marks the token used and returns its email. The update only matches an unused,
  // unexpired token, so two clicks on one link cannot both sign in.
  async consumeMagicLinkToken(
    tokenHash: string,
    now: Date,
  ): Promise<Result<{ email: string }, DBError | UnauthorizedError>> {
    try {
      const consumed = await db.magicLinkToken.updateManyAndReturn({
        where: { tokenHash, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
        select: { email: true },
      });
      const token = consumed[0];
      if (token === undefined) {
        return Err(
          new UnauthorizedError(
            "That sign-in link has expired or was already used.",
          ),
        );
      }

      return Ok({ email: token.email });
    } catch (cause) {
      return Err(new DBError(cause));
    }
  },

  async upsertUserByEmail(email: string): Promise<Result<Viewer, DBError>> {
    try {
      const user = await db.user.upsert({
        where: { email },
        create: { email },
        update: {},
        select: { id: true, email: true },
      });
      return Ok(user);
    } catch (cause) {
      return Err(new DBError(cause));
    }
  },

  async createSession(session: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<Result<void, DBError>> {
    try {
      await db.session.create({ data: session });
      return Ok.EMPTY;
    } catch (cause) {
      return Err(new DBError(cause));
    }
  },

  // Null means no live session. That is the normal signed-out case, not an error.
  async getSessionUser(
    tokenHash: string,
    now: Date,
  ): Promise<Result<Viewer | null, DBError>> {
    try {
      const session = await db.session.findFirst({
        where: { tokenHash, expiresAt: { gt: now } },
        select: { user: { select: { id: true, email: true } } },
      });
      if (session === null) {
        return Ok(null);
      }

      return Ok(session.user);
    } catch (cause) {
      return Err(new DBError(cause));
    }
  },

  async deleteSession(tokenHash: string): Promise<Result<void, DBError>> {
    try {
      await db.session.deleteMany({ where: { tokenHash } });
      return Ok.EMPTY;
    } catch (cause) {
      return Err(new DBError(cause));
    }
  },
};
