import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import tseslint from "typescript-eslint";

const RAW_CONTROL_MESSAGE =
  "Use the shadcn component from @/components/ui instead of a raw element.";

export default defineConfig([
  globalIgnores([
    ".next/**",
    ".next-e2e/**",
    "out/**",
    "next-env.d.ts",
    "src/generated/**",
    "test-results/**",
    "playwright-report/**",
  ]),
  ...nextVitals,
  {
    files: ["**/*.{ts,tsx}"],
    extends: [
      ...tseslint.configs.strictTypeChecked,
      ...tseslint.configs.stylisticTypeChecked,
    ],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "@typescript-eslint/consistent-type-definitions": "off",
      "@typescript-eslint/consistent-type-imports": [
        "error",
        { prefer: "type-imports", fixStyle: "inline-type-imports" },
      ],
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_" },
      ],
      "@typescript-eslint/no-misused-promises": [
        "error",
        { checksVoidReturn: { attributes: false } },
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector: "TSEnumDeclaration",
          message: "Use a Zod enum or a union of string literals, not a TS enum.",
        },
      ],
    },
  },
  {
    // All database access goes through the owning feature's db/dbUtils.ts.
    files: ["**/*.{ts,tsx}"],
    ignores: ["**/db/dbUtils.ts", "src/server/db/client.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: ["@prisma/client", "@/server/db/client"],
          patterns: [
            {
              group: [
                "@prisma/client/*",
                "@prisma/adapter-pg",
                "**/generated/prisma",
                "**/generated/prisma/**",
                "**/server/db/client",
                "**/server/db/client.ts",
              ],
              message:
                "Call the owning feature's dbUtils exports instead of importing the Prisma client.",
            },
          ],
        },
      ],
    },
  },
  {
    // Every control comes from the design system, so focus, hover and press stay consistent.
    files: ["src/**/*.tsx"],
    ignores: ["src/components/ui/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "TSEnumDeclaration",
          message: "Use a Zod enum or a union of string literals, not a TS enum.",
        },
        {
          selector:
            "JSXOpeningElement[name.name=/^(button|input|textarea|select)$/]",
          message: RAW_CONTROL_MESSAGE,
        },
      ],
    },
  },
  {
    // Installed from the shadcn registry. Kept as shipped so updates apply cleanly.
    files: [
      "src/components/ui/**",
      "src/components/copy-button.tsx",
      "src/components/empty-state.tsx",
      "src/components/fancy-link.tsx",
      "src/components/page-shell.tsx",
      "src/components/section-label.tsx",
      "src/components/settings-row.tsx",
    ],
    extends: [tseslint.configs.disableTypeChecked],
    rules: {
      "@typescript-eslint/no-unnecessary-condition": "off",
      "@typescript-eslint/consistent-type-imports": "off",
    },
  },
]);
