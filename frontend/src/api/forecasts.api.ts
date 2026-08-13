import { FORECASTS_ROUTES } from "./forecasts.api.constants";
import { apiRequest } from "./http";

export interface ForecastPoint {
  periodStart: string;
  predictedValue: number;
  confidenceLow: number | null;
  confidenceHigh: number | null;
}

export interface MetricForecast {
  daily: ForecastPoint[];
  monthly: ForecastPoint[];
}

// Mirrors forecast.service.ts's OfficeForecast exactly — one entry per
// predicted metric, each carrying both stored granularities plus whatever
// confidence band the BI/ML API sent (null per point, not just per office,
// since that's how the backend forwards it — see ForecastChart.tsx for how
// a whole-office "no CI" note is actually derived from this).
export interface OfficeForecast {
  clientsCount: MetricForecast;
  revenue: MetricForecast;
  opsCount: MetricForecast;
}

export interface NetworkForecastPoint {
  periodStart: string;
  predictedValue: number;
}

export interface NetworkMetricForecast {
  daily: NetworkForecastPoint[];
  monthly: NetworkForecastPoint[];
}

// No confidence fields at all (not just null) — modules.md: an individual
// office's band isn't meaningfully summable across offices, so the network
// view's forecast never carries one, mirroring forecast.service.ts's
// NetworkForecast type exactly.
export interface NetworkForecast {
  clientsCount: NetworkMetricForecast;
  revenue: NetworkMetricForecast;
  opsCount: NetworkMetricForecast;
}

// Mirrors metrics.service.ts's PredictedChangeSignal exactly.
export interface PredictedChangeSignal {
  predictedValue: number | null;
  baselineValue: number | null;
  changePercent: number | null;
}

export interface PredictedChangeSignals {
  clientsCount: PredictedChangeSignal;
  revenue: PredictedChangeSignal;
  opsCount: PredictedChangeSignal;
}

export interface GetOfficeForecastResponse {
  office: { id: string; name: string; region: string | null };
  forecast: OfficeForecast;
  predictedChangeSignals: PredictedChangeSignals;
}

// A `type`, not `interface` — apiRequest's `query` option needs the implicit
// index-signature compatibility only a `type` alias gets (same reasoning as
// dashboard.api.ts's GetOfficeDashboardParams).
export type GetOfficeForecastParams = {
  officeId?: string;
};

export async function getOfficeForecast(params: GetOfficeForecastParams): Promise<GetOfficeForecastResponse> {
  return apiRequest<GetOfficeForecastResponse>(FORECASTS_ROUTES.OFFICE, { query: params });
}

// Mirrors metrics.service.ts's PredictedChangeRankingRow exactly.
export interface PredictedChangeRankingRow {
  officeId: string;
  officeName: string;
  region: string | null;
  predictedValue: number;
  baselineValue: number | null;
  changePercent: number | null;
}

export interface GetNetworkForecastResponse {
  forecast: NetworkForecast;
  predictedChangeSignals: PredictedChangeSignals;
  /** Every office's own predicted-change signal for revenue, sorted by
   * changePercent descending — the Revenue tab's leaderboard reads from
   * either end (RevenueChangeLeaderboard.tsx). */
  revenueChangeRanking: PredictedChangeRankingRow[];
}

export async function getNetworkForecast(): Promise<GetNetworkForecastResponse> {
  return apiRequest<GetNetworkForecastResponse>(FORECASTS_ROUTES.NETWORK);
}
