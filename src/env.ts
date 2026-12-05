import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

const isProduction = process.env.NODE_ENV === "production";

// Fakes stand in for paid services in browser tests. They must never reach production.
const testOnlySwitch = z
  .literal("1")
  .optional()
  .refine((value) => value === undefined || !isProduction, {
    error: "This switch is for tests only. Remove it in production.",
  });

export const env = createEnv({
  server: {
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    DATABASE_URL: z.url(),
    AUTUMN_API_KEY: z.string().optional(),
    OPENROUTER_API_KEY: z.string().optional(),
    OPENROUTER_MODEL: z.string().optional(),
    SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
    APP_URL: z.url().optional(),
    AUTUMN_FAKE: testOnlySwitch,
    // Lets two dev servers run from one checkout during browser tests.
    NEXT_DIST_DIR: z.string().optional(),
  },
  client: {
    NEXT_PUBLIC_SUPABASE_URL: z.url(),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
  },
  runtimeEnv: {
    NODE_ENV: process.env.NODE_ENV,
    DATABASE_URL: process.env.DATABASE_URL,
    AUTUMN_API_KEY: process.env.AUTUMN_API_KEY,
    OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY,
    OPENROUTER_MODEL: process.env.OPENROUTER_MODEL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    APP_URL: process.env.APP_URL,
    AUTUMN_FAKE: process.env.AUTUMN_FAKE,
    NEXT_DIST_DIR: process.env.NEXT_DIST_DIR,
  },
  skipValidation: process.env.SKIP_ENV_VALIDATION === "1",
  emptyStringAsUndefined: true,
});
