import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    // All test files share one TEST_DATABASE_URL Postgres instance (see
    // setupEnv.ts) and several call resetDatabase() (TRUNCATEs every
    // table) in beforeEach — running files in parallel let one file's
    // reset truncate tables out from under another file's still-running
    // test (caught via office.service.test.ts flaking at a partial row
    // count). Sequential is the simple, guaranteed-correct fix; conventions.md
    // already accepts real-DB-over-mocks as a speed tradeoff.
    fileParallelism: false,
    // Points the Prisma client (and anything else reading process.env) at
    // TEST_DATABASE_URL instead of the dev database before any test file's
    // own imports run. See conventions.md's Testing section.
    setupFiles: ["./src/test/setupEnv.ts"],
    // Runs once, in its own process, before any test file — migrates the
    // test database so it's never stale.
    globalSetup: ["./src/test/globalSetup.ts"],
  },
});
