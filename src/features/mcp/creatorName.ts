import "server-only";

import { env } from "@/env";
import { createSupabaseAdminClient } from "@/features/auth/supabase/admin";
import { creatorNameFromEmail } from "@/features/search/runSearch";

const namesByUserId = new Map<string, string>();
const MAX_REMEMBERED_NAMES = 1000;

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
