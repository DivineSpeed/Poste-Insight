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
