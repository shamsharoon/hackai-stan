import { createBrowserClient } from "@supabase/ssr";

import { env } from "@/env";

// For client components that need Supabase directly. It shares the session
// cookies with the server client.
export function createSupabaseBrowserClient() {
  return createBrowserClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}
