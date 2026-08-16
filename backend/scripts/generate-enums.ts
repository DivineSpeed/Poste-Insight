// Generates backend/src/lib/enums.generated.ts from every enum in prisma/schema.prisma, then
// copies it verbatim to frontend/src/api/enums.generated.ts — one generation pass, two identical
// outputs, so the two can never drift from each other.
//
// Two distinct problems this solves:
// - The frontend needs plain enum values (role checks, activity-log event types, anomaly
//   severity, ...) but must never depend on @prisma/client itself: that package bundles a
//   query-engine binary reference and a whole DB-runtime footprint that makes no sense in a
//   browser bundle.
// - Backend code meant to be *shareable* with the frontend later can't depend on @prisma/client
//   either, for the same reason. Backend code that isn't meant to be shared keeps importing
//   straight from @prisma/client as before.
//
// schema.prisma is the one human-edited source. Prisma's own generator mechanically derives
// @prisma/client's runtime enum exports from it — this script just adds a second mechanical
// derivation, Prisma-free, consumed by both packages.
//
// Run this one on the HOST, not `docker compose exec backend ...`: the backend container only
// bind-mounts backend/, so it has no filesystem access to write into frontend/ at all.
//
// New enums added to schema.prisma need a line added below — there's no way to enumerate "every
// exported enum" from @prisma/client generically — re-run `npm run generate:enums` after.
import { copyFileSync } from "node:fs";
import { join } from "node:path";
import {
  AnalysisStatus,
  AnomalySeverity,
  AuthEventType,
  NotificationSourceType,
  PredictionGranularity,
  PredictionMetric,
  UserRole,
} from "@prisma/client";
import { writeGeneratedConstFile } from "./lib/writeGeneratedConstFile";

const backendOutputPath = join(__dirname, "..", "src", "lib", "enums.generated.ts");
const frontendOutputPath = join(__dirname, "..", "..", "frontend", "src", "api", "enums.generated.ts");

const blocks = [
  { constName: "USER_ROLE", typeName: "UserRole", values: UserRole },
  { constName: "AUTH_EVENT_TYPE", typeName: "AuthEventType", values: AuthEventType },
  { constName: "PREDICTION_METRIC", typeName: "PredictionMetric", values: PredictionMetric },
  { constName: "PREDICTION_GRANULARITY", typeName: "PredictionGranularity", values: PredictionGranularity },
  { constName: "ANOMALY_SEVERITY", typeName: "AnomalySeverity", values: AnomalySeverity },
  { constName: "ANALYSIS_STATUS", typeName: "AnalysisStatus", values: AnalysisStatus },
  { constName: "NOTIFICATION_SOURCE_TYPE", typeName: "NotificationSourceType", values: NotificationSourceType },
];

writeGeneratedConstFile({
  outputPath: backendOutputPath,
  generatorLabel: "backend/scripts/generate-enums.ts",
  sourceLabel: "backend/prisma/schema.prisma (via @prisma/client)",
  regenerateCommand: "npm run generate:enums",
  blocks,
});
copyFileSync(backendOutputPath, frontendOutputPath);

console.log(`Generated ${blocks.length} enums -> ${backendOutputPath}`);
console.log(`Copied -> ${frontendOutputPath}`);
