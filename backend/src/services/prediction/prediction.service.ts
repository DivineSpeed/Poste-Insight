import { Prisma, PredictionGranularity, PredictionMetric } from "@prisma/client";
import { getPredictions } from "../../clients/biApi/client";
import type { PredictionRow } from "../../clients/biApi/client.schemas";
import { env } from "../../config/env";
import { bulkUpsert } from "../../lib/bulkUpsert";
import { addDays, formatDateOnly } from "../../lib/date";
import { prisma } from "../../lib/prisma";

// Maps the wire's own lowercase snake_case metric value (client.schemas.ts's
// PredictionRow, deliberately kept Prisma-free per conventions.md's clients/
// layering rule — clients/ never imports Prisma) onto the Prisma
// PredictionMetric enum this table actually needs. The one place that
// translation happens.
const WIRE_METRIC_TO_PREDICTION_METRIC: Record<PredictionRow["metric"], PredictionMetric> = {
  clients_count: PredictionMetric.CLIENTS_COUNT,
  revenue: PredictionMetric.REVENUE,
  ops_count: PredictionMetric.OPS_COUNT,
};

const INSERT_COLUMNS = ["officeId", "periodStart", "metric", "granularity", "predictedValue", "confidenceLow", "confidenceHigh"];
const UPDATE_COLUMNS = INSERT_COLUMNS.filter((column) => !["officeId", "periodStart", "metric", "granularity"].includes(column));

// Upsert by natural key (officeId, periodStart, metric, granularity) —
// PredictionSnapshot has no external id (same reasoning as KpiSnapshot:
// conventions.md's Naming section), hence generateId: true here. `granularity`
// is a real, caller-supplied dimension of the row, not derived from it —
// this table stores daily and monthly rows for the same office/metric/
// period-start side by side (see the type's own schema comment for why).
// Both enum columns need an explicit ::"..." cast — Postgres has no
// implicit text->enum cast, the same reason anomaly.service.ts's jsonb
// column needs its own explicit cast (conventions.md's Database section).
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

function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function startOfUtcMonth(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
}

// Removes forecast rows whose period has fully passed — unlike KPI history,
// a forecast for a period that already happened isn't useful data to keep
// around. Grain-aware, not one shared cutoff: a daily row is stale once its
// day is in the past; a monthly row is stale once its month start falls
// before the monthly window's own current start boundary (today +
// PREDICTION_DAILY_WINDOW_DAYS) — that catches both a month that's fully
// passed *and* a month that has "graduated" into the daily window and
// would otherwise sit alongside its own fresh daily rows for the same
// period.
async function pruneExpiredPredictions(): Promise<void> {
  const today = startOfUtcDay(new Date());
  const monthlyWindowStart = startOfUtcMonth(addDays(today, env.PREDICTION_DAILY_WINDOW_DAYS));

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

// Everything from PREDICTION_DAILY_WINDOW_DAYS out to the full
// PREDICTION_FORECAST_DAYS horizon, at monthly granularity, exactly as the
// BI/ML API returns it.
async function refreshMonthlyPredictions(): Promise<void> {
  const now = new Date();
  const from = addDays(now, env.PREDICTION_DAILY_WINDOW_DAYS);
  const to = addDays(now, env.PREDICTION_FORECAST_DAYS - 1);
  const rows = await getPredictions({ from: formatDateOnly(from), to: formatDateOnly(to), granularity: "monthly" });
  await upsertPredictionSnapshots(rows, PredictionGranularity.MONTHLY);
}

// Two independent fetches, not one derived from the other — module H's
// "store the finest grain, derive the rest live" rule (used for KPI)
// deliberately does NOT apply here: a forecast's confidence band isn't
// ours to re-aggregate without knowing the model that produced it, so each
// displayed granularity is fetched and stored exactly as the BI/ML API
// returns it (see conventions.md's Database section, modules.md's
// Prediction cache entry). One function still covers both the first run
// and every recurring cron tick (see kpiPredictionsPoll.job.ts) — and,
// unlike kpi.service.ts, that's the *same* full-window fetch every time,
// not a one-time backfill followed by a narrow rolling-window refresh.
// KPI's split exists purely to avoid re-fetching ~5 years of largely-static
// history on every tick; a forecast has no equivalent "settled, unlikely
// to change" portion — every period in the window, near or far, is the
// model's current answer for that period, and a later model run could
// revise any of them, not just the near-term ones. Refetching the whole
// window every tick is also cheap in practice (~12k rows at this scale,
// well under KPI's own one-time 73k-row backfill), so there's no
// performance reason to add a KPI-style split either.
export async function refreshPredictions(): Promise<void> {
  await pruneExpiredPredictions();
  await Promise.all([refreshDailyPredictions(), refreshMonthlyPredictions()]);
}
