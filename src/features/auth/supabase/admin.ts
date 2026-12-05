import "server-only";

import { createClient } from "@supabase/supabase-js";

import { env } from "@/env";

// The service role client skips row security and can act as any user. It is
// only used to make dev sign-in links. Never import it from a client component.
export function createSupabaseAdminClient(serviceRoleKey: string) {
  return createClient(env.NEXT_PUBLIC_SUPABASE_URL, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
