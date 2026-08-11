import { Prisma } from "@prisma/client";
import { getKpis } from "../../clients/biApi/client";
import type { KpiRow } from "../../clients/biApi/client.schemas";
import { env } from "../../config/env";
import { bulkUpsert } from "../../lib/bulkUpsert";
import { formatDateOnly, subtractDays } from "../../lib/date";
import { recordKpiRefreshCompleted } from "../../lib/kpiRefreshStatus";

const INSERT_COLUMNS = [
  "officeId",
  "periodStart",
  "clientsCount",
  "opsCount",
  "revenue",
  "avgWaitTimeMin",
  "avgProcessingTimeMin",
  "parcelVolume",
  "avgParcelDelayDays",
  "delayedParcelCount",
  "activeAgentsCount",
  "complaintsCount",
];
const UPDATE_COLUMNS = INSERT_COLUMNS.filter((column) => column !== "officeId" && column !== "periodStart");

// Upsert by natural key (officeId, periodStart) — KpiSnapshot has no
// external id (see conventions.md's Naming section: unlike Office/Anomaly,
// its source has no external id, so it's a local surrogate key, hence
// generateId: true here).
export async function upsertKpiSnapshots(rows: KpiRow[]): Promise<void> {
  await bulkUpsert({
    table: "KpiSnapshot",
    conflictColumns: ["officeId", "periodStart"],
    insertColumns: INSERT_COLUMNS,
    updateColumns: UPDATE_COLUMNS,
    generateId: true,
    rows: rows.map(
      (row) => Prisma.sql`
        ${row.officeId}, ${new Date(row.periodStart)}, ${row.clientsCount}, ${row.opsCount}, ${row.revenue},
        ${row.avgWaitTimeMin}, ${row.avgProcessingTimeMin}, ${row.parcelVolume}, ${row.avgParcelDelayDays},
        ${row.delayedParcelCount}, ${row.activeAgentsCount}, ${row.complaintsCount}
      `,
    ),
  });
}

// One-time full historical backfill (module F: "a one-time full historical
// backfill runs once, at first startup/seed"). The window is
// env-configurable (KPI_BACKFILL_DAYS, default 5 years) rather than tied to
// mock-bi-api's own arbitrarily-generated 2-year range — API-CONTRACT.md
// makes no claim about how much real history the actual BI/ML warehouse
// holds, and asking for more than exists is harmless (the API just returns
// fewer rows), so the default errs generous rather than truncating a real
// deployment's history. See kpiPredictionsPoll.job.ts for how "first run"
// is detected.
export async function backfillKpiHistory(): Promise<void> {
  const to = subtractDays(new Date(), 1); // yesterday — today is still partial
  const from = subtractDays(to, env.KPI_BACKFILL_DAYS - 1);
  const rows = await getKpis({ from: formatDateOnly(from), to: formatDateOnly(to), granularity: "daily" });
  await upsertKpiSnapshots(rows);
}

// Recurring rolling-window refresh (module F: "each cycle re-fetches/
// upserts a rolling recent window"). Idempotent slack for late
// corrections/our own downtime, not a freshness requirement — see
// config/env.ts. The one function both the cron tick and US-17's manual
// trigger call, which is what makes kpiRefreshStatus.ts's timestamp
// accurate regardless of which one fired it.
export async function refreshKpiRollingWindow(): Promise<void> {
  const to = subtractDays(new Date(), 1);
  const from = subtractDays(to, env.KPI_ROLLING_WINDOW_DAYS - 1);
  const rows = await getKpis({ from: formatDateOnly(from), to: formatDateOnly(to), granularity: "daily" });
  await upsertKpiSnapshots(rows);
  recordKpiRefreshCompleted();
}
