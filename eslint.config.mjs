// @ts-check
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/.turbo/**",
      "packages/db/drizzle/**",
      "**/*.config.{js,mjs,cjs}",
    ],
  },

  js.configs.recommended,
  ...tseslint.configs.recommended,

  {
    rules: {
      // Existing code has many `any`s: surface them without blocking commits.
      "@typescript-eslint/no-explicit-any": "warn",
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      "no-console": ["warn", { allow: ["warn", "error"] }],
    },
  },

  // Node: API and database tooling
  {
    files: ["apps/api/**/*.ts", "apps/api/test/**/*.mjs", "packages/db/**/*.{ts,mjs}", "packages/config/**/*.ts"],
    languageOptions: { globals: globals.node },
    rules: {
      // Seed/reset/test scripts are CLI tools that report progress with console.log.
      "no-console": "off",
    },
  },

  // Browser: React app and UI package
  {
    files: ["apps/web/**/*.{ts,tsx}", "packages/ui/**/*.{ts,tsx}"],
    languageOptions: { globals: globals.browser },
    plugins: { "react-hooks": reactHooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
    },
  },
);
