import { prisma } from "../lib/prisma";

// Truncates every table so each test starts from a known-empty state —
// needed because tests assert on exact row counts. Never call this against
// DATABASE_URL pointed at anything but TEST_DATABASE_URL (setupEnv.ts
// enforces that for the whole test run).
export async function resetDatabase(): Promise<void> {
  await prisma.$executeRawUnsafe(
    `TRUNCATE TABLE "Office", "User", "AuthActivityLog", "KpiSnapshot", "PredictionSnapshot", "Anomaly", "Notification", "AIInsight", "PasswordRevealToken", "PasswordRevealSession" RESTART IDENTITY CASCADE`,
  );
}
