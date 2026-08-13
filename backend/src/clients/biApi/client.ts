import { BI_API_ENDPOINTS } from "./client.constants";
import { fetchFromBiApi } from "./client.http";
import { buildQueryString } from "./client.queryString";
import {
  anomaliesResponseSchema,
  kpisResponseSchema,
  officesResponseSchema,
  predictionsResponseSchema,
  type AnomalyRow,
  type KpiRow,
  type Office,
  type PredictionRow,
} from "./client.schemas";

export async function getOffices(): Promise<Office[]> {
  const data = await fetchFromBiApi(BI_API_ENDPOINTS.OFFICES);
  return officesResponseSchema.parse(data);
}

export interface PeriodRangeQueryParams {
  officeId?: string;
  from: string; // YYYY-MM-DD
  to: string;
  granularity?: "daily" | "monthly" | "yearly";
}

// English `officeId` in our own code — never `bureauId` (conventions.md's
// Naming section) — mapped onto the wire's literal `bureau_id` query key
// here, the one place that mapping happens.
export async function getKpis(params: PeriodRangeQueryParams): Promise<KpiRow[]> {
  const query = buildQueryString({
    bureau_id: params.officeId,
    from: params.from,
    to: params.to,
    granularity: params.granularity,
  });
  const data = await fetchFromBiApi(`${BI_API_ENDPOINTS.KPIS}${query}`);
  return kpisResponseSchema.parse(data);
}

// Reuses PeriodRangeQueryParams as-is (no `metric` filter param) — the one
// caller so far, kpiPredictionsPoll.job.ts's refreshPredictions(), always
// wants every metric for every office in one call, matching how getKpis()
// itself is always called unfiltered by the same job. A per-metric filter
// would be speculative until a real caller needs one.
export async function getPredictions(params: PeriodRangeQueryParams): Promise<PredictionRow[]> {
  const query = buildQueryString({
    bureau_id: params.officeId,
    from: params.from,
    to: params.to,
    granularity: params.granularity,
  });
  const data = await fetchFromBiApi(`${BI_API_ENDPOINTS.PREDICTIONS}${query}`);
  return predictionsResponseSchema.parse(data);
}

export interface AnomalyQueryParams {
  officeId?: string;
  from?: string;
  to?: string;
}

export async function getAnomalies(params: AnomalyQueryParams = {}): Promise<AnomalyRow[]> {
  const query = buildQueryString({ bureau_id: params.officeId, from: params.from, to: params.to });
  const data = await fetchFromBiApi(`${BI_API_ENDPOINTS.ANOMALIES}${query}`);
  return anomaliesResponseSchema.parse(data);
}
