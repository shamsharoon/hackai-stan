"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { env } from "@/env";
import { requestSignIn } from "@/features/auth/requestSignIn";
import { createSupabaseServerClient } from "@/features/auth/supabase/server";
import { emailSchema, type RequestSignInResult } from "@/features/auth/types";

// These are server actions, not tRPC procedures, because they set cookies. The
// tRPC link streams its response, and a streamed response cannot set a cookie.

// The address the sign-in link points back to. APP_URL wins when it is set.
async function requestOrigin(): Promise<string> {
  if (env.APP_URL !== undefined) {
    return env.APP_URL.replace(/\/+$/, "");
  }

  const requestHeaders = await headers();
  const host =
    requestHeaders.get("x-forwarded-host") ??
    requestHeaders.get("host") ??
    "localhost:3000";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? "http";
  return `${protocol}://${host}`;
}

export async function requestSignInAction(
  rawEmail: string,
): Promise<RequestSignInResult> {
  const email = emailSchema.safeParse(rawEmail);
  if (!email.success) {
    return { ok: false, message: "Enter a valid email address." };
  }

  const result = await requestSignIn({
    email: email.data,
    origin: await requestOrigin(),
  });
  if (result.err) {
    console.error("[sign-in] request failed", result.val.cause);
    return {
      ok: false,
      message: "Sign-in is not available right now. Try again.",
    };
  }

  return { ok: true, delivery: result.val };
}

export async function signOutAction(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signOut();
  if (error !== null) {
    console.error("[sign-out] failed", error);
  }

  redirect("/");
}
