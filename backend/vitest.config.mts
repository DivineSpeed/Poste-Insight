import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    // Points the Prisma client (and anything else reading process.env) at
    // TEST_DATABASE_URL instead of the dev database before any test file's
    // own imports run. See conventions.md's Testing section.
    setupFiles: ["./src/test/setupEnv.ts"],
    // Runs once, in its own process, before any test file — migrates the
    // test database so it's never stale.
    globalSetup: ["./src/test/globalSetup.ts"],
  },
});
