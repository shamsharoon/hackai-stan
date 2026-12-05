import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { Err, Ok, type Result } from "ts-results";

import { env } from "@/env";
import { DB_UTILS } from "@/features/auth/db/dbUtils";
import { hashToken } from "@/features/auth/tokens";
import type { Viewer } from "@/features/auth/types";
import type { DBError } from "@/server/errors";

const SESSION_COOKIE = "wp_session";

// The signed-in user for this request, or null. Cached so the header and the
// page share one lookup.
export const getViewer = cache(
  async (): Promise<Result<Viewer | null, DBError>> => {
    const cookieStore = await cookies();
    const sessionToken = cookieStore.get(SESSION_COOKIE)?.value;
    if (sessionToken === undefined) {
      return Ok(null);
    }

    const viewer = await DB_UTILS.getSessionUser(
      hashToken(sessionToken),
      new Date(),
    );
    if (viewer.err) {
      return Err(viewer.val);
    }

    return Ok(viewer.val);
  },
);

// For app pages. A signed-out visitor goes to the sign-in page.
export async function requireViewer(): Promise<Viewer> {
  const viewer = await getViewer();
  if (viewer.err) {
    // A page cannot render without knowing who is asking. Next shows its error page.
    throw viewer.val;
  }
  if (viewer.val === null) {
    redirect("/");
  }

  return viewer.val;
}

export async function startSession(session: {
  sessionToken: string;
  expiresAt: Date;
}): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, session.sessionToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.NODE_ENV === "production",
    path: "/",
    expires: session.expiresAt,
  });
}

export async function endSession(): Promise<Result<void, DBError>> {
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(SESSION_COOKIE)?.value;
  if (sessionToken === undefined) {
    return Ok.EMPTY;
  }

  const deleted = await DB_UTILS.deleteSession(hashToken(sessionToken));
  if (deleted.err) {
    return Err(deleted.val);
  }

  cookieStore.delete(SESSION_COOKIE);
  return Ok(deleted.val);
}
