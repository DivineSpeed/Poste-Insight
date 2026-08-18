import type { PerformancePoint } from "../../api/dashboard.api";
import type { ForecastPoint, NetworkForecastPoint } from "../../api/forecasts.api";

// Near-term chart: 30 days actual vs. 30 days forecast, a balanced 1:1
// window — a frontend-only display choice, coincidentally matching
// backend's PREDICTION_DAILY_WINDOW_DAYS default.
export const FORECAST_NEAR_TERM_HISTORY_DAYS = 30;

// Long-term chart: trailing 6 months of actual monthly history feeding into
// the forecast horizon — enough to see the trend without the chart being
// mostly history.
export const FORECAST_LONG_TERM_HISTORY_MONTHS = 6;

export interface HistoricalPoint {
  periodStart: string;
  value: number;
}

// Shared by both OfficeForecastView and NetworkForecastView — pulls one
// metric's series out of the shared PerformancePoint[] history fetch.
export function extractHistoricalPoints(performance: PerformancePoint[], metric: "clientsCount" | "revenue" | "opsCount"): HistoricalPoint[] {
  return performance.map((point) => ({ periodStart: point.periodStart, value: point[metric] }));
}

// One combined x-axis (`categories`) with two value arrays of matching
// length so historical/forecast ECharts series share the axis and meet at
// the boundary (see buildSeries' bridge handling).
export interface MergedForecastSeries {
  categories: string[];
  historicalValues: (number | null)[];
  forecastValues: (number | null)[];
  /** undefined when the series structurally never has a confidence band
   * (network view) — distinct from "present but null" (an office forecast
   * with no band, module J's ~12% no-CI archetype). */
  confidenceLow?: (number | null)[];
  confidenceHigh?: (number | null)[];
  /** Whether any real forecast row was returned — distinct from the padded
   * arrays always being non-empty once there's any historical data. */
  hasForecastData: boolean;
  /** Only meaningful when confidenceLow/confidenceHigh are present — true
   * once at least one real forecast point carries a band. */
  hasConfidenceData: boolean;
  /** Index of the boundary (last historical/bridge) point, for the chart's
   * "today" divider — null when there's no historical data. */
  todayIndex: number | null;
}

// One metric, one timeframe (near-term daily or long-term monthly) — each
// chart shows one granularity on its own axis, so there's no cross-grain
// overlap to filter out.
function buildSeries<T extends { periodStart: string; predictedValue: number }>(
  historical: HistoricalPoint[],
  forecastPoints: T[],
  confidenceOf?: (point: T) => { low: number | null; high: number | null },
): MergedForecastSeries {
  const sortedForecast = [...forecastPoints].sort((a, b) => a.periodStart.localeCompare(b.periodStart));

  const historicalValues: (number | null)[] = historical.map((point) => point.value);
  const forecastValues: (number | null)[] = historical.map(() => null);

  // Bridge: the forecast line's value at the last historical index is set
  // to that same historical value, so the two lines meet with no visual
  // gap — the historical series doesn't get a matching change, it simply
  // has no data past that point (its own array already ends there).
  const todayIndex = historical.length > 0 ? historical.length - 1 : null;
  if (todayIndex !== null) {
    forecastValues[todayIndex] = historical[todayIndex].value;
  }
  for (const point of sortedForecast) {
    forecastValues.push(point.predictedValue);
  }
  for (let i = 0; i < sortedForecast.length; i++) {
    historicalValues.push(null);
  }

  const categories = [...historical.map((point) => point.periodStart), ...sortedForecast.map((point) => point.periodStart)];

  const base = {
    categories,
    historicalValues,
    forecastValues,
    hasForecastData: sortedForecast.length > 0,
    todayIndex,
  };

  if (!confidenceOf) {
    return { ...base, hasConfidenceData: false };
  }

  const confidenceLow = [...historical.map(() => null), ...sortedForecast.map((point) => confidenceOf(point).low)];
  const confidenceHigh = [...historical.map(() => null), ...sortedForecast.map((point) => confidenceOf(point).high)];
  return {
    ...base,
    confidenceLow,
    confidenceHigh,
    hasConfidenceData: sortedForecast.some((point) => confidenceOf(point).low !== null && confidenceOf(point).high !== null),
  };
}

// Office view — forecast rows carry a real (possibly null) confidence
// band. Pass a metric's `.daily` array for the near-term chart, `.monthly`
// for long-term.
export function buildOfficeMetricSeries(historical: HistoricalPoint[], forecastPoints: ForecastPoint[]): MergedForecastSeries {
  return buildSeries(historical, forecastPoints, (point) => ({ low: point.confidenceLow, high: point.confidenceHigh }));
}

// Network view — no confidence band at all, structurally (see
// MergedForecastSeries' own confidenceLow/confidenceHigh doc).
export function buildNetworkMetricSeries(historical: HistoricalPoint[], forecastPoints: NetworkForecastPoint[]): MergedForecastSeries {
  return buildSeries(historical, forecastPoints);
}

export interface PeakForecastPoint {
  periodStart: string;
  predictedValue: number;
}

// The long-term chart's monthly forecast reduced to its single highest
// point, for staffing/counter-hours planning ahead of a busy period.
// Accepts either office or network forecast shapes — only
// periodStart/predictedValue are read.
export function findPeakForecastMonth(monthly: { periodStart: string; predictedValue: number }[]): PeakForecastPoint | null {
  if (monthly.length === 0) {
    return null;
  }
  return monthly.reduce((peak, point) => (point.predictedValue > peak.predictedValue ? point : peak));
}
