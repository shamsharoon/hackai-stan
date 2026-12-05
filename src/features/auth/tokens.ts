import { createHash, randomBytes } from "node:crypto";

export const MAGIC_LINK_MINUTES = 15;
export const SESSION_DAYS = 30;

// Only the hash is stored. A leaked database cannot be used to sign in.
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function createToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashToken(token) };
}

export function minutesFromNow(minutes: number): Date {
  return new Date(Date.now() + minutes * 60 * 1000);
}
