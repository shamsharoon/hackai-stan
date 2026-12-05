import { Err, Ok, type Result } from "ts-results";

import type { McpKeySummary } from "@/features/mcp/types";
import { db } from "@/server/db/client";
import { DBError, NotFoundError, UnauthorizedError } from "@/server/errors";

const summarySelect = {
  id: true,
  prefix: true,
  createdAt: true,
  revokedAt: true,
} as const;

export type CreateKeyInput = {
  userId: string;
  keyHash: string;
  prefix: string;
};

export const DB_UTILS = {
  async createKey(
    input: CreateKeyInput,
  ): Promise<Result<McpKeySummary, DBError>> {
    try {
      const row = await db.mcpKey.create({
        data: {
          userId: input.userId,
          keyHash: input.keyHash,
          prefix: input.prefix,
        },
        select: summarySelect,
      });
      return Ok(row);
    } catch (cause) {
      return Err(new DBError(cause));
    }
  },

  // Newest first. Revoked keys stay in the list so a person can see what was cut off.
  async listKeysForUser(
    userId: string,
  ): Promise<Result<McpKeySummary[], DBError>> {
    try {
      const rows = await db.mcpKey.findMany({
        where: { userId },
        select: summarySelect,
        orderBy: { createdAt: "desc" },
      });
      return Ok(rows);
    } catch (cause) {
      return Err(new DBError(cause));
    }
  },

  // Revoking twice keeps the first revoke time. A key that belongs to someone
  // else is reported as not found.
  async revokeKey(
    keyId: string,
    userId: string,
  ): Promise<Result<McpKeySummary, DBError | NotFoundError>> {
    try {
      await db.mcpKey.updateMany({
        where: { id: keyId, userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      const row = await db.mcpKey.findFirst({
        where: { id: keyId, userId },
        select: summarySelect,
      });
      if (row === null) {
        return Err(new NotFoundError("Key not found."));
      }
      return Ok(row);
    } catch (cause) {
      return Err(new DBError(cause));
    }
  },

  // The user a key belongs to, when the key exists and is not revoked.
  async getLiveKeyOwner(
    keyHash: string,
  ): Promise<Result<string, DBError | UnauthorizedError>> {
    try {
      const row = await db.mcpKey.findUnique({
        where: { keyHash },
        select: { userId: true, revokedAt: true },
      });
      if (row === null || row.revokedAt !== null) {
        return Err(new UnauthorizedError("That MCP key is not valid."));
      }
      return Ok(row.userId);
    } catch (cause) {
      return Err(new DBError(cause));
    }
  },
};
