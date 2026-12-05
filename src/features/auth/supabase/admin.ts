import "server-only";

import { createClient } from "@supabase/supabase-js";

import { env } from "@/env";

export function createSupabaseAdminClient(serviceRoleKey: string) {
  return createClient(env.NEXT_PUBLIC_SUPABASE_URL, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
