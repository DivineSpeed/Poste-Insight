// Module D's read side — every stored PredictionSnapshot row, reshaped for
// the office/network forecast views. No date-range/aggregation needed here:
// unlike KpiSnapshot, each granularity is already fetched and stored at
// exactly its own display resolution (conventions.md's Database section),
// so this is a straight read + reshape, not a query-time rollup.
import { PredictionGranularity, PredictionMetric } from "@prisma/client";
import { prisma } from "../../lib/prisma";

export type ForecastMetricKey = "clientsCount" | "revenue" | "opsCount";

// Enum -> response-field-name translation, same one-place-only pattern
// prediction.service.ts's WIRE_METRIC_TO_PREDICTION_METRIC already uses for
// the opposite direction (wire string -> enum).
const METRIC_KEYS: Record<PredictionMetric, ForecastMetricKey> = {
  [PredictionMetric.CLIENTS_COUNT]: "clientsCount",
  [PredictionMetric.REVENUE]: "revenue",
  [PredictionMetric.OPS_COUNT]: "opsCount",
};

export interface ForecastPoint {
  periodStart: Date;
  predictedValue: number;
  confidenceLow: number | null;
  confidenceHigh: number | null;
}

export interface MetricForecast {
  daily: ForecastPoint[];
  monthly: ForecastPoint[];
}

export type OfficeForecast = Record<ForecastMetricKey, MetricForecast>;

function emptyOfficeForecast(): OfficeForecast {
  return {
    clientsCount: { daily: [], monthly: [] },
    revenue: { daily: [], monthly: [] },
    opsCount: { daily: [], monthly: [] },
  };
}

// Office view (modules.md module D) — every metric, both granularities, for
// one office. `confidenceLow`/`confidenceHigh` forwarded as stored (they're
// null exactly when the BI/ML API sent no band, per module J's documented
// edge case) — never re-derived here, per this table's own "each grain
// fetched and stored exactly as the BI/ML API returns it" rule.
export async function getOfficeForecast(officeId: string): Promise<OfficeForecast> {
  const rows = await prisma.predictionSnapshot.findMany({
    where: { officeId },
    orderBy: { periodStart: "asc" },
  });

  const result = emptyOfficeForecast();
  for (const row of rows) {
    const point: ForecastPoint = {
      periodStart: row.periodStart,
      predictedValue: row.predictedValue.toNumber(),
      confidenceLow: row.confidenceLow?.toNumber() ?? null,
      confidenceHigh: row.confidenceHigh?.toNumber() ?? null,
    };
    const bucket = row.granularity === PredictionGranularity.DAILY ? "daily" : "monthly";
    result[METRIC_KEYS[row.metric]][bucket].push(point);
  }
  return result;
}

export interface NetworkForecastPoint {
  periodStart: Date;
  predictedValue: number;
}

export interface NetworkMetricForecast {
  daily: NetworkForecastPoint[];
  monthly: NetworkForecastPoint[];
}

export type NetworkForecast = Record<ForecastMetricKey, NetworkMetricForecast>;

function emptyNetworkForecast(): NetworkForecast {
  return {
    clientsCount: { daily: [], monthly: [] },
    revenue: { daily: [], monthly: [] },
    opsCount: { daily: [], monthly: [] },
  };
}

// Network view (modules.md module D) — summed predicted_value across every
// office, per metric/granularity/period. No confidence band at this level
// (modules.md: "individual per-office bands aren't meaningfully summable"),
// so this is a genuinely narrower type than the office view's ForecastPoint,
// not the same shape with nulled-out fields. Plain SUM with no date_trunc/
// weighted-division involved, so Prisma's own groupBy expresses it directly
// — no raw SQL needed here, unlike metrics.service.ts's H functions.
export async function getNetworkForecast(): Promise<NetworkForecast> {
  const grouped = await prisma.predictionSnapshot.groupBy({
    by: ["periodStart", "metric", "granularity"],
    _sum: { predictedValue: true },
    orderBy: { periodStart: "asc" },
  });

  const result = emptyNetworkForecast();
  for (const row of grouped) {
    const point: NetworkForecastPoint = {
      periodStart: row.periodStart,
      predictedValue: row._sum.predictedValue?.toNumber() ?? 0,
    };
    const bucket = row.granularity === PredictionGranularity.DAILY ? "daily" : "monthly";
    result[METRIC_KEYS[row.metric]][bucket].push(point);
  }
  return result;
}
