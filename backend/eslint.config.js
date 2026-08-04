const tseslint = require("typescript-eslint");

module.exports = tseslint.config(
  {
    ignores: ["dist/**", "node_modules/**", "eslint.config.js", "vitest.config.mts"],
  },
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: __dirname,
      },
    },
    rules: {
      // A `_`-prefixed name signals "intentionally unused" — e.g. Express's
      // 4-arg error-handler signature requires `next` in position even when
      // unused. See conventions.md.
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      // Application code goes through the centralized `lib/logger.ts`
      // pino instance, never `console.*` directly — see conventions.md.
      "no-console": "error",
      // Express's own types don't declare route handlers/middleware as
      // returning Promise<void>, so an async handler (every one, once
      // Prisma's involved) trips this rule purely from the type mismatch —
      // not a real bug, especially with express-async-errors installed to
      // actually catch the rejection. The well-known, standard fix for
      // Express + typescript-eslint: relax the check for function
      // arguments specifically, not wrap every handler.
      "@typescript-eslint/no-misused-promises": ["error", { checksVoidReturn: { arguments: false } }],
    },
  },
  {
    // no-console guards *application* code (routes/services/etc. that run
    // inside the deployed server and must go through lib/logger.ts). A
    // one-off, host-run generator script (scripts/) isn't application code
    // — same reasoning as generate-bureaus.ts's console.log in mock-bi-api,
    // whose package has no no-console rule at all.
    files: ["scripts/**"],
    rules: {
      "no-console": "off",
    },
  },
  {
    // Vitest's `expect.any(...)`/mock helpers type loosely enough to trip
    // the "unsafe" family of rules — a well-known, accepted friction point
    // with type-aware linting + test frameworks, not a real safety issue.
    files: ["**/*.test.ts"],
    rules: {
      "@typescript-eslint/no-unsafe-assignment": "off",
      "@typescript-eslint/no-unsafe-member-access": "off",
      "@typescript-eslint/no-unsafe-call": "off",
      "@typescript-eslint/no-unsafe-argument": "off",
    },
  },
);
