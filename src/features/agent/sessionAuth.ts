import "server-only";

import { createClient } from "@supabase/supabase-js";
import { extractBearerToken, type AuthFn } from "eve/channels/auth";
import type { SessionAuthContext } from "eve/context";

import { env } from "@/env";
import type { Viewer } from "@/features/auth/types";

const SUPABASE_AUTHENTICATOR = "supabase";

// Who may call the agent: a browser that sends the signed-in user's Supabase
// access token as a bearer token. The agent runs as its own service, and on
// Vercel its routes skip src/proxy.ts, so it cannot refresh the app's session
// cookies. A bearer token needs no refresh here: the browser client keeps it
// fresh and this function only checks it.
export const supabaseSessionAuth: AuthFn<Request> = async (request) => {
  const token = extractBearerToken(request.headers.get("authorization"));
  if (token === null) {
    return null;
  }

  const supabase = createClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

  // getClaims checks the token's signature and expiry.
  const { data, error } = await supabase.auth.getClaims(token);
  if (error !== null || data === null) {
    return null;
  }

  const { sub, email } = data.claims;
  if (typeof sub !== "string" || typeof email !== "string") {
    return null;
  }

  return {
    authenticator: SUPABASE_AUTHENTICATOR,
    issuer: env.NEXT_PUBLIC_SUPABASE_URL,
    principalId: sub,
    principalType: "user",
    attributes: { email },
  };
};

// The app's viewer for the caller of the current turn, or null when the caller
// did not come through supabaseSessionAuth.
export function viewerFromCaller(
  caller: SessionAuthContext | null,
): Viewer | null {
  if (caller === null) {
    return null;
  }
  if (caller.authenticator !== SUPABASE_AUTHENTICATOR) {
    return null;
  }

  const email = caller.attributes.email;
  if (typeof email !== "string") {
    return null;
  }

  return { id: caller.principalId, email };
}
