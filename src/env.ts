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
    ANTHROPIC_API_KEY: z.string().optional(),
    RESEND_API_KEY: z.string().optional(),
    EMAIL_FROM: z.string().optional(),
    APP_URL: z.url().optional(),
    AUTUMN_FAKE: testOnlySwitch,
    EMAIL_FAKE: testOnlySwitch,
    // Lets two dev servers run from one checkout during browser tests.
    NEXT_DIST_DIR: z.string().optional(),
  },
  client: {},
  runtimeEnv: {
    NODE_ENV: process.env.NODE_ENV,
    DATABASE_URL: process.env.DATABASE_URL,
    AUTUMN_API_KEY: process.env.AUTUMN_API_KEY,
    ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    EMAIL_FROM: process.env.EMAIL_FROM,
    APP_URL: process.env.APP_URL,
    AUTUMN_FAKE: process.env.AUTUMN_FAKE,
    EMAIL_FAKE: process.env.EMAIL_FAKE,
    NEXT_DIST_DIR: process.env.NEXT_DIST_DIR,
  },
  skipValidation: process.env.SKIP_ENV_VALIDATION === "1",
  emptyStringAsUndefined: true,
});
