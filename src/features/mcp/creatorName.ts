import "server-only";

import { env } from "@/env";
import { createSupabaseAdminClient } from "@/features/auth/supabase/admin";
import { creatorNameFromEmail } from "@/features/search/runSearch";

// A key only knows its owner's user id. The email is in Supabase Auth, so the
// draft an assistant gets is signed with the same name as the one on the web
// page. With no service role key, or when the lookup fails, the draft is
// signed with the neutral default.
export async function creatorNameForUser(userId: string): Promise<string> {
  const neutralName = creatorNameFromEmail("");

  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (serviceRoleKey === undefined) {
    return neutralName;
  }

  const admin = createSupabaseAdminClient(serviceRoleKey);
  const { data, error } = await admin.auth.admin.getUserById(userId);
  if (error !== null) {
    return neutralName;
  }

  const email = data.user.email;
  if (email === undefined) {
    return neutralName;
  }

  return creatorNameFromEmail(email);
}
