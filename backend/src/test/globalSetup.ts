import { execSync } from "node:child_process";

// Runs once, before any test file, in its own process — keeps the test
// database's schema in sync so tests never run against a stale one.
export default function setup(): void {
  execSync("npx prisma migrate deploy", {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL },
  });
}
