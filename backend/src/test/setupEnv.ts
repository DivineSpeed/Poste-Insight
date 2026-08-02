// Runs before each test file's own imports (Vitest `setupFiles`), so the
// Prisma client singleton (backend/src/lib/prisma.ts) connects to the test
// database instead of the dev one the moment it's first imported.
if (!process.env.TEST_DATABASE_URL) {
  throw new Error("TEST_DATABASE_URL is not set — see .env.example.");
}

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
