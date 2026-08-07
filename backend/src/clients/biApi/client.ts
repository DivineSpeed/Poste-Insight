import { BI_API_ENDPOINTS } from "./client.constants";
import { fetchFromBiApi } from "./client.http";
import { buildQueryString } from "./client.queryString";
import {
  anomaliesResponseSchema,
  kpisResponseSchema,
  officesResponseSchema,
  type AnomalyRow,
  type KpiRow,
  type Office,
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
