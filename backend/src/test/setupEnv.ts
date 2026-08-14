// Runs before each test file's own imports (Vitest `setupFiles`), so the
// Prisma client singleton (backend/src/lib/prisma.ts) connects to the test
// database instead of the dev one the moment it's first imported.
if (!process.env.TEST_DATABASE_URL) {
  throw new Error("TEST_DATABASE_URL is not set — see .env.example.");
}

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;

// The real LLM_QUEUE_INTERVAL_MS/CAP (lib/llmQueue.ts, shared by anomaly
// analysis and AI insight generation) default to a deliberately slow,
// conservative rate cap (1 request per 5s) for a real hosted provider's
// free tier — far too slow for a test suite, and both
// anomalyAnalysis.queue.test.ts/insightGeneration.queue.test.ts mock the
// actual LLM-calling function anyway (no real LLM call ever happens in
// tests), so there's no real rate limit to respect here. interval: 0
// disables p-queue's interval-based throttling entirely (back to
// concurrency-only), same as before this rate cap existed.
process.env.LLM_QUEUE_INTERVAL_MS = "0";
process.env.LLM_QUEUE_INTERVAL_CAP = "999999";
