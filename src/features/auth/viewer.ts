import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";

import { createSupabaseServerClient } from "@/features/auth/supabase/server";
import type { Viewer } from "@/features/auth/types";

export const getViewer = cache(async (): Promise<Viewer | null> => {
  const supabase = await createSupabaseServerClient();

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

export async function requireViewer(): Promise<Viewer> {
  const viewer = await getViewer();
  if (viewer === null) {
    redirect("/");
  }

  return viewer;
}
