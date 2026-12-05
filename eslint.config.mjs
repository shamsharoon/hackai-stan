import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// The Next default, nothing stricter. This is a hackathon build.
export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    ".next-e2e/**",
    "out/**",
    "next-env.d.ts",
    "src/generated/**",
    "test-results/**",
    "playwright-report/**",
    // Build output of the eve agent.
    ".eve/**",
    ".output/**",
    // The vendored Stageshow kit is checked upstream (see its README.md).
    "src/components/stageshow/**",
    // Other checkouts of this repo live here while agents work in parallel.
    ".claude/**",
  ]),
]);
