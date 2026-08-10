import type { AnomalySeverity } from "./enums.generated";
import { ANOMALIES_ROUTES } from "./anomalies.api.constants";
import { apiRequest } from "./http";

// Mirrors anomaly.controller.ts's toAnomalyResponse — anomalyScore is a
// plain number here, not Prisma's Decimal (which serializes to a string by
// default; the backend converts it explicitly before it ever reaches this
// client). Only ever a COMPLETED anomaly (module I: a still-PENDING row is
// invisible everywhere until analysis finishes), so description/severity/
// patternInsight are typed nullable (matching the DB schema) but never
// actually null on a row this endpoint returns.
export interface AnomalySummary {
  id: string;
  officeId: string;
  occurredAt: string;
  anomalyScore: number;
  details: Record<string, unknown>;
  description: string | null;
  severity: AnomalySeverity | null;
  patternInsight: string | null;
}

// A `type`, not `interface` — apiRequest's `query` option requires
// assignability to Record<string, ...>, which only a `type` alias gets
// (TypeScript's "implicit index signature" compatibility doesn't apply to
// `interface` declarations). Matches ListUsersParams's own shape for the
// same reason (there, a z.infer<...> already produces a `type`).
export type ListAnomaliesParams = {
  officeId?: string;
  severity?: AnomalySeverity[];
  /** YYYY-MM-DD, inclusive of the whole day. */
  from?: string;
  /** YYYY-MM-DD, inclusive of the whole day. */
  to?: string;
  page?: number;
  pageSize?: number;
};

export interface ListAnomaliesResult {
  anomalies: AnomalySummary[];
  total: number;
  page: number;
  pageSize: number;
}

export async function listAnomalies(params: ListAnomaliesParams): Promise<ListAnomaliesResult> {
  return apiRequest<ListAnomaliesResult>(ANOMALIES_ROUTES.LIST, { query: params });
}

export async function getAnomaly(id: string): Promise<AnomalySummary> {
  const { anomaly } = await apiRequest<{ anomaly: AnomalySummary }>(ANOMALIES_ROUTES.DETAIL(id));
  return anomaly;
}
