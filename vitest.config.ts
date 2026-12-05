import path from "node:path";

import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "src") },
  },
  test: {
    include: ["src/**/*.test.ts", "prisma/**/*.test.ts"],
    environment: "node",
    env: { SKIP_ENV_VALIDATION: "1" },
  },
});
