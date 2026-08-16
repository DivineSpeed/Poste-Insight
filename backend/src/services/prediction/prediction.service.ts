import { Prisma, PredictionGranularity, PredictionMetric } from "@prisma/client";
import { getPredictions } from "../../clients/biApi/client";
import type { PredictionRow } from "../../clients/biApi/client.schemas";
import { env } from "../../config/env";
import { bulkUpsert } from "../../lib/bulkUpsert";
import { addDays, formatDateOnly, startOfUtcDay, startOfUtcMonth } from "../../lib/date";
import { prisma } from "../../lib/prisma";

// Maps the wire's own snake_case metric value (client.schemas.ts's PredictionRow, kept
// Prisma-free per conventions.md's clients/ layering rule) onto the Prisma PredictionMetric enum
// — the one place that translation happens.
const WIRE_METRIC_TO_PREDICTION_METRIC: Record<PredictionRow["metric"], PredictionMetric> = {
  clients_count: PredictionMetric.CLIENTS_COUNT,
  revenue: PredictionMetric.REVENUE,
  ops_count: PredictionMetric.OPS_COUNT,
};

const INSERT_COLUMNS = ["officeId", "periodStart", "metric", "granularity", "predictedValue", "confidenceLow", "confidenceHigh"];
const UPDATE_COLUMNS = INSERT_COLUMNS.filter((column) => !["officeId", "periodStart", "metric", "granularity"].includes(column));

// Upsert by natural key (officeId, periodStart, metric, granularity) — PredictionSnapshot has no
// external id (same as KpiSnapshot), hence generateId: true. `granularity` is a real,
// caller-supplied dimension: this table stores daily and monthly rows for the same
// office/metric/period-start side by side. Both enum columns need an explicit ::"..." cast —
// Postgres has no implicit text->enum cast.
export async function upsertPredictionSnapshots(rows: PredictionRow[], granularity: PredictionGranularity): Promise<void> {
  await bulkUpsert({
    table: "PredictionSnapshot",
    conflictColumns: ["officeId", "periodStart", "metric", "granularity"],
    insertColumns: INSERT_COLUMNS,
    updateColumns: UPDATE_COLUMNS,
    generateId: true,
    rows: rows.map(
      (row) => Prisma.sql`
        ${row.officeId}, ${new Date(row.periodStart)}, ${WIRE_METRIC_TO_PREDICTION_METRIC[row.metric]}::"PredictionMetric",
        ${granularity}::"PredictionGranularity", ${row.predictedValue}, ${row.confidenceLow}, ${row.confidenceHigh}
      `,
    ),
  });
}

// Removes forecast rows whose period has fully passed — unlike KPI history, a stale forecast
// isn't useful data to keep. Grain-aware: a daily row is stale once its day is past; a monthly
// row is stale once its own month has fully finished (periodStart before the current month).
async function pruneExpiredPredictions(): Promise<void> {
  const today = startOfUtcDay(new Date());
  const monthlyWindowStart = startOfUtcMonth(today);

  await prisma.predictionSnapshot.deleteMany({
    where: { granularity: PredictionGranularity.DAILY, periodStart: { lt: today } },
  });
  await prisma.predictionSnapshot.deleteMany({
    where: { granularity: PredictionGranularity.MONTHLY, periodStart: { lt: monthlyWindowStart } },
  });
}

// The next PREDICTION_DAILY_WINDOW_DAYS days, at daily granularity, exactly
// as the BI/ML API returns them.
async function refreshDailyPredictions(): Promise<void> {
  const from = new Date();
  const to = addDays(from, env.PREDICTION_DAILY_WINDOW_DAYS - 1);
  const rows = await getPredictions({ from: formatDateOnly(from), to: formatDateOnly(to), granularity: "daily" });
  await upsertPredictionSnapshots(rows, PredictionGranularity.DAILY);
}

// The full PREDICTION_FORECAST_DAYS horizon, at monthly granularity, starting from the current
// month rather than picking up only after the daily window ends. Deliberately overlaps
// refreshDailyPredictions' own window: the near-term month(s) get both a DAILY row per day and a
// MONTHLY row for the same stretch, which the unique key already supports. The Forecasts page's
// long-term trend chart wants a continuous "this month so far" point, not a gap where the
// near-term month would otherwise only exist at daily grain — the near-term chart still only
// reads DAILY rows and the long-term chart only MONTHLY, so the overlap is invisible to either
// one individually.
async function refreshMonthlyPredictions(): Promise<void> {
  const now = new Date();
  const from = startOfUtcMonth(now);
  const to = addDays(now, env.PREDICTION_FORECAST_DAYS - 1);
  const rows = await getPredictions({ from: formatDateOnly(from), to: formatDateOnly(to), granularity: "monthly" });
  await upsertPredictionSnapshots(rows, PredictionGranularity.MONTHLY);
}

// Two independent fetches, not one derived from the other — module H's "store the finest grain,
// derive the rest live" rule deliberately doesn't apply here: a forecast's confidence band isn't
// ours to re-aggregate without knowing the model that produced it, so each granularity is fetched
// and stored exactly as the BI/ML API returns it. One function covers both the first run and
// every recurring tick — unlike kpi.service.ts, it's the same full-window fetch every time, not a
// backfill-then-narrow-refresh split: a forecast has no "settled, unlikely to change" portion the
// way KPI history does, since a later model run could revise any period. Refetching the whole
// window every tick is also cheap in practice (~12k rows vs. KPI's one-time 73k-row backfill).
export async function refreshPredictions(): Promise<void> {
  await pruneExpiredPredictions();
  await Promise.all([refreshDailyPredictions(), refreshMonthlyPredictions()]);
}
