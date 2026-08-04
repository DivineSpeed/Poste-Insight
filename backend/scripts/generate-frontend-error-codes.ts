// Generates frontend/src/api/errorCodes.generated.ts from this package's own
// ERROR_CODES, so the frontend gets a fully-typed ErrorCode union covering
// every valid API error code — not just the ones the UI happens to branch
// on today — without a hand-maintained duplicate. backend/src/lib/errorCodes.ts
// stays the one *edited* source; this output is derived, checked into git
// (same reasoning as mock-bi-api/scripts/generate-bureaus.ts), and never
// hand-edited. Re-run manually (`npm run generate:error-codes`) after any
// change to errorCodes.ts — see conventions.md's Centralized values table.
//
// Run this one on the HOST, not `docker compose exec backend ...`: the
// backend container only bind-mounts backend/ (see docker-compose.yml), so
// it has no filesystem access to write into frontend/ at all (unlike
// generate-bureaus.ts, which only ever writes within its own package and is
// container-safe).
import { join } from "node:path";
import { ERROR_CODES } from "../src/lib/errorCodes";
import { writeGeneratedConstFile } from "./lib/writeGeneratedConstFile";

const outputPath = join(__dirname, "..", "..", "frontend", "src", "api", "errorCodes.generated.ts");

writeGeneratedConstFile({
  outputPath,
  generatorLabel: "backend/scripts/generate-frontend-error-codes.ts",
  sourceLabel: "backend/src/lib/errorCodes.ts",
  regenerateCommand: "npm run generate:error-codes",
  blocks: [{ constName: "ERROR_CODES", typeName: "ErrorCode", values: ERROR_CODES }],
});

console.log(`Generated ${Object.keys(ERROR_CODES).length} error codes -> ${outputPath}`);
