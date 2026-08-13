import type { PerformancePoint } from "../../api/dashboard.api";
import type { ForecastPoint, NetworkForecastPoint } from "../../api/forecasts.api";

// Near-term chart: last 30 days actual vs. next 30 days forecast — a
// balanced 1:1 window (not the old 90-day one, which let history dwarf the
// forecast on the same axis). Matches PREDICTION_DAILY_WINDOW_DAYS's
// default, though this is a frontend-only display choice, not a value
// shared with the backend.
export const FORECAST_NEAR_TERM_HISTORY_DAYS = 30;

// Long-term chart: trailing 6 months of actual monthly history feeding into
// however much of the forecast horizon is stored (up to
// PREDICTION_FORECAST_DAYS, ~a year) — enough to see the trend the forecast
// is extending, without the chart being mostly history.
export const FORECAST_LONG_TERM_HISTORY_MONTHS = 6;

export interface HistoricalPoint {
  periodStart: string;
  value: number;
}

// Shared by both OfficeForecastView and NetworkForecastView — both already
// fetch their historical trend via the existing dashboard endpoints
// (PerformancePoint[]), this just pulls out one metric's own series in the
// shape the builders below expect. Used for both the near-term (daily) and
// long-term (monthly) historical fetches — same shape either way.
export function extractHistoricalPoints(performance: PerformancePoint[], metric: "clientsCount" | "revenue" | "opsCount"): HistoricalPoint[] {
  return performance.map((point) => ({ periodStart: point.periodStart, value: point[metric] }));
}

// ForecastChart's own input shape — one combined x-axis (`categories`) with
// two value arrays of the same length, so a historical and a forecast
// ECharts series can share the axis and visually connect at the boundary
// (the last historical index is deliberately shared by both series' values
// — see buildSeries' `bridge` handling — rather than adding a duplicate
// category for it).
export interface MergedForecastSeries {
  categories: string[];
  historicalValues: (number | null)[];
  forecastValues: (number | null)[];
  /** undefined entirely for a series type that structurally never has a
   * confidence band (the network view) — distinct from "present but every
   * value is null" (an office whose forecast genuinely has no band, module
   * J's ~12% no-CI archetype), which is what actually triggers the "no
   * confidence interval available" note (modules.md module D). */
  confidenceLow?: (number | null)[];
  confidenceHigh?: (number | null)[];
  /** Whether any real forecast row was returned at all — distinct from the
   * padded arrays above always being non-empty once there's *any*
   * historical data (the bridge point alone would otherwise look like
   * "forecast data exists" to a naive check on forecastValues). */
  hasForecastData: boolean;
  /** Only meaningful when confidenceLow/confidenceHigh are present — true
   * once at least one real forecast point actually carries a band. */
  hasConfidenceData: boolean;
  /** Index of the boundary (last historical / bridge) point, for
   * ForecastChart's "today" divider — null when there's no historical data
   * at all (nothing to divide from). */
  todayIndex: number | null;
}

// One metric, one timeframe (near-term daily, or long-term monthly) — the
// caller picks which raw arrays to pass in; there's no other difference
// between "near-term" and "long-term" at this layer once each chart only
// ever shows one granularity on its own axis (a monthly point never shares
// an axis with daily points anymore, so there's no cross-grain overlap to
// filter out the way the old single merged chart needed).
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

// Office view — forecast rows carry a real (possibly null) confidence band.
// Called with either a metric's `.daily` or `.monthly` array — the near-
// term chart passes daily, the long-term chart passes monthly.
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

// The long-term chart's monthly forecast array, reduced to its single
// highest point — ties directly to project-description.md's own framing
// ("anticipate demand... staffing levels, counter hours, before a busy
// period hits") rather than leaving that number buried in the chart.
// Works for both the office (ForecastPoint) and network (NetworkForecastPoint)
// shapes — only periodStart/predictedValue are read.
export function findPeakForecastMonth(monthly: { periodStart: string; predictedValue: number }[]): PeakForecastPoint | null {
  if (monthly.length === 0) {
    return null;
  }
  return monthly.reduce((peak, point) => (point.predictedValue > peak.predictedValue ? point : peak));
}
