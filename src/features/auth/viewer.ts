import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";

import { createSupabaseServerClient } from "@/features/auth/supabase/server";
import type { Viewer } from "@/features/auth/types";

// The signed-in user for this request, or null. `cache` makes a page, its
// layout and its tRPC calls share one check.
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const supabase = await createSupabaseServerClient();

  // getClaims checks the token's signature. It does not trust the cookie as is.
  const { data, error } = await supabase.auth.getClaims();
  if (error !== null || data === null) {
    return null;
  }

  const { sub, email } = data.claims;
  if (typeof sub !== "string" || typeof email !== "string") {
    return null;
  }

  return { id: sub, email };
});

// For app pages: a signed-out visitor goes to the sign-in page.
export async function requireViewer(): Promise<Viewer> {
  const viewer = await getViewer();
  if (viewer === null) {
    redirect("/");
  }

  return viewer;
}
