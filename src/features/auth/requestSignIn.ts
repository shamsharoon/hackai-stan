import "server-only";

import { Err, Ok, type Result } from "ts-results";

import { env } from "@/env";
import { createSupabaseAdminClient } from "@/features/auth/supabase/admin";
import { createSupabaseServerClient } from "@/features/auth/supabase/server";
import type { SignInDelivery } from "@/features/auth/types";
import { NotConnectedError } from "@/server/errors";

const CONFIRM_PATH = "/auth/confirm";

// Dev and browser tests: make the link ourselves, send no email, and print it.
// The browser tests read this exact line from the server log.
async function logDevSignInLink(input: {
  email: string;
  origin: string;
  serviceRoleKey: string;
}): Promise<Result<SignInDelivery, NotConnectedError>> {
  const admin = createSupabaseAdminClient(input.serviceRoleKey);
  const { data, error } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email: input.email,
  });
  if (error !== null) {
    return Err(new NotConnectedError("supabase", error));
  }

  // A first-time email comes back as type "signup", so the type is read from
  // the answer instead of assumed.
  const url = new URL(CONFIRM_PATH, input.origin);
  url.searchParams.set("token_hash", data.properties.hashed_token);
  url.searchParams.set("type", data.properties.verification_type);

  console.log(`[dev sign-in] ${input.email} ${url.toString()}`);
  return Ok("log");
}

async function emailSignInLink(input: {
  email: string;
  origin: string;
}): Promise<Result<SignInDelivery, NotConnectedError>> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: input.email,
    options: {
      emailRedirectTo: new URL(CONFIRM_PATH, input.origin).toString(),
    },
  });
  if (error !== null) {
    return Err(new NotConnectedError("supabase", error));
  }

  return Ok("email");
}

// Starts a magic-link sign-in. `origin` is the address the link points back to.
export async function requestSignIn(input: {
  email: string;
  origin: string;
}): Promise<Result<SignInDelivery, NotConnectedError>> {
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (serviceRoleKey !== undefined && env.NODE_ENV !== "production") {
    return logDevSignInLink({ ...input, serviceRoleKey });
  }

  return emailSignInLink(input);
}
