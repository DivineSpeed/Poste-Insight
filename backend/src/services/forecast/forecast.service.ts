// Every stored PredictionSnapshot row, reshaped for the office/network forecast views. No
// date-range/aggregation needed — unlike KpiSnapshot, each granularity is already fetched and
// stored at exactly its own display resolution, so this is a straight read + reshape.
import { PredictionGranularity, PredictionMetric } from "@prisma/client";
import { prisma } from "../../lib/prisma";

export type ForecastMetricKey = "clientsCount" | "revenue" | "opsCount";

// Enum -> response-field-name translation, same one-place-only pattern prediction.service.ts's
// WIRE_METRIC_TO_PREDICTION_METRIC uses for the opposite direction.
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

// Every metric, both granularities, for one office. confidenceLow/confidenceHigh forwarded as
// stored (null exactly when the BI/ML API sent no band) — never re-derived here, per this
// table's own "fetched and stored exactly as returned" rule.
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

// Summed predicted_value across every office, per metric/granularity/period. No confidence band
// at this level — individual per-office bands aren't meaningfully summable, so this is a
// genuinely narrower type than the office view's ForecastPoint. Plain SUM with no date_trunc/
// weighted-division, so Prisma's own groupBy expresses it directly.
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
