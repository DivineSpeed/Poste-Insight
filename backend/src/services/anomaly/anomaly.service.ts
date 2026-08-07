import { Prisma } from "@prisma/client";
import { getAnomalies } from "../../clients/biApi/client";
import type { AnomalyRow } from "../../clients/biApi/client.schemas";
import { env } from "../../config/env";
import { bulkUpsert } from "../../lib/bulkUpsert";
import { formatDateOnly, subtractDays } from "../../lib/date";
import { ANOMALY_SCORE_CUTOFF } from "./anomaly.constants";

// Upsert by id — Anomaly.id IS the BI/ML side's own external id, same
// pattern as Office (conventions.md's Naming section). Rows below the
// pre-filter cutoff are discarded before ever reaching the database (module
// H: "never shown, never analyzed" — not a display-time filter).
//
// updateColumns deliberately only ever touches officeId/occurredAt/
// anomalyScore/details — never description/severity/patternInsight/
// analysisStatus. Those are module I's async analysis fields, written
// later; a re-poll of an already-seen anomaly id must not clobber a
// completed analysis.
export async function upsertAnomalies(rows: AnomalyRow[]): Promise<void> {
  const passing = rows.filter((row) => row.anomalyScore >= ANOMALY_SCORE_CUTOFF);

  await bulkUpsert({
    table: "Anomaly",
    conflictColumns: ["id"],
    insertColumns: ["id", "officeId", "occurredAt", "anomalyScore", "details"],
    updateColumns: ["officeId", "occurredAt", "anomalyScore", "details"],
    rows: passing.map(
      // details is jsonb — needs an explicit cast; Prisma's raw-query
      // parameter binding has no schema context to infer it the way the
      // normal upsert()/create() API does.
      (row) => Prisma.sql`
        ${row.id}, ${row.officeId}, ${new Date(row.occurredAt)}, ${row.anomalyScore}, ${JSON.stringify(row.details)}::jsonb
      `,
    ),
  });
}

// One-time full historical backfill (module F, module J's 2-year mock
// history) — both from/to are optional per API-CONTRACT.md, omitted
// entirely to get the full range.
export async function backfillAnomalyHistory(): Promise<void> {
  const rows = await getAnomalies({});
  await upsertAnomalies(rows);
}

// Recurring rolling-window refresh, matching ANOMALIES_POLL_CRON's 2-minute
// cadence. Window size is idempotent slack for late-arriving analysis on
// the BI/ML side and our own downtime, not a freshness requirement — see
// config/env.ts.
export async function refreshAnomalyRollingWindow(): Promise<void> {
  const to = new Date();
  const from = subtractDays(to, env.ANOMALY_ROLLING_WINDOW_DAYS - 1);
  const rows = await getAnomalies({ from: formatDateOnly(from), to: formatDateOnly(to) });
  await upsertAnomalies(rows);
}
