import "server-only";

import { env } from "@/env";
import { createSupabaseAdminClient } from "@/features/auth/supabase/admin";
import { creatorNameFromEmail } from "@/features/search/runSearch";

// The name each key owner signs with, kept for as long as this server process
// lives. Without it every tool call asks Supabase Auth for the same email.
const namesByUserId = new Map<string, string>();
// Far more key owners than one server will see. Past this the list starts over.
const MAX_REMEMBERED_NAMES = 1000;

// A key only knows its owner's user id. The email is in Supabase Auth, so the
// draft an assistant gets is signed with the same name as the one on the web
// page. With no service role key, or when the lookup fails, the draft is
// signed with the neutral default, and the lookup runs again next time.
export async function creatorNameForUser(userId: string): Promise<string> {
  const remembered = namesByUserId.get(userId);
  if (remembered !== undefined) {
    return remembered;
  }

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

  const name = creatorNameFromEmail(email);
  if (namesByUserId.size >= MAX_REMEMBERED_NAMES) {
    namesByUserId.clear();
  }
  namesByUserId.set(userId, name);
  return name;
}
