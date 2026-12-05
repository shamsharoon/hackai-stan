import "server-only";

import { createHash, randomBytes } from "node:crypto";

import { Err, Ok, type Result } from "ts-results";

import { DB_UTILS } from "@/features/mcp/db/dbUtils";
import type { NewMcpKey } from "@/features/mcp/types";
import { UnauthorizedError, type DBError } from "@/server/errors";

const KEY_START = "wp_";
// "wp_" and the next 8 characters. Enough to tell keys apart, far too little to guess one.
const PREFIX_LENGTH = KEY_START.length + 8;

// A key is 32 random bytes, so a plain SHA-256 is enough. There is no short
// password here for a slow hash to protect.
function hashKey(rawKey: string): string {
  return createHash("sha256").update(rawKey).digest("hex");
}

// Makes a key for the user. The full key is in the result and nowhere else.
export async function createKey(
  userId: string,
): Promise<Result<NewMcpKey, DBError>> {
  const rawKey = KEY_START + randomBytes(32).toString("base64url");

  const saved = await DB_UTILS.createKey({
    userId,
    keyHash: hashKey(rawKey),
    prefix: rawKey.slice(0, PREFIX_LENGTH),
  });
  if (saved.err) {
    return Err(saved.val);
  }

  return Ok({ key: rawKey, summary: saved.val });
}

// The id of the user a key belongs to. A missing, unknown or revoked key is
// an UnauthorizedError.
export async function verifyKey(
  rawKey: string,
): Promise<Result<string, DBError | UnauthorizedError>> {
  if (!rawKey.startsWith(KEY_START)) {
    return Err(new UnauthorizedError("That MCP key is not valid."));
  }

  const owner = await DB_UTILS.getLiveKeyOwner(hashKey(rawKey));
  if (owner.err) {
    return Err(owner.val);
  }

  return Ok(owner.val);
}
