import { DASHBOARD_ROUTES } from "./dashboard.api.constants";
import { apiRequest } from "./http";

export type Granularity = "daily" | "monthly" | "yearly";

// Mirrors metrics.service.ts's StatCard shape exactly — value/previousValue
// are the equal-length current/previous period aggregates, deltaPercent is
// null whenever computeDelta couldn't compute a meaningful change (no prior
// data, or a previous value of 0).
export interface StatCard {
  value: number | null;
  previousValue: number | null;
  deltaPercent: number | null;
}

export interface StatCards {
  clientsCount: StatCard;
  opsCount: StatCard;
  revenue: StatCard;
  avgWaitTimeMin: StatCard;
  avgProcessingTimeMin: StatCard;
  delayRatePercent: StatCard;
  csi: StatCard;
  workloadPerAgent: StatCard;
  clientsPerAgent: StatCard;
}

// One CSI term's contribution — rawValue is the term's own real-world
// number (raw complaint/delayed-parcel count, avg wait/processing minutes),
// never the normalized 0-1 score the formula scores on internally (see
// metrics.service.ts's CsiTermBreakdown — a score/percentage reads as
// ambiguous or, for complaints specifically, actively misleading). null
// when this office's period had no underlying data for the term (dropped,
// weights renormalized among the rest). weight is the renormalized weight
// actually applied (0 when dropped), not the fixed 0.40/0.27/0.20/0.13.
export interface CsiTermBreakdown {
  rawValue: number | null;
  weight: number;
}

export interface CsiBreakdown {
  complaint: CsiTermBreakdown;
  wait: CsiTermBreakdown;
  processing: CsiTermBreakdown;
  delay: CsiTermBreakdown;
}

export interface PerformancePoint {
  periodStart: string;
  clientsCount: number;
  opsCount: number;
  revenue: number;
}

export interface QosPoint {
  periodStart: string;
  avgWaitTimeMin: number | null;
  avgProcessingTimeMin: number | null;
  complaintRatePercent: number | null;
  delayRatePercent: number | null;
  revenuePerClient: number | null;
}

export interface PeakActivityPoint {
  /** 0 = Sunday .. 6 = Saturday, matching Postgres's EXTRACT(DOW ...) (metrics.service.ts). */
  dayOfWeek: number;
  opsCount: number;
}

export interface DashboardPeriod {
  from: string;
  to: string;
  granularity: Granularity;
  /** The equal-length immediately-preceding range every stat-card delta was computed against — see DeltaBadge. */
  previous: { from: string; to: string };
}

export interface OfficeDashboard {
  office: { id: string; name: string; region: string | null };
  period: DashboardPeriod;
  statCards: StatCards;
  csiBreakdown: CsiBreakdown;
  trend: { performance: PerformancePoint[]; qualityOfService: QosPoint[] };
  networkAverageTrend: QosPoint[];
  peakActivity: PeakActivityPoint[];
}

// A `type`, not `interface` — apiRequest's `query` option needs the implicit
// index-signature compatibility only a `type` alias gets (same reasoning as
// ListAnomaliesParams).
export type GetOfficeDashboardParams = {
  officeId?: string;
  from: string;
  to: string;
  granularity?: Granularity;
};

export async function getOfficeDashboard(params: GetOfficeDashboardParams): Promise<OfficeDashboard> {
  return apiRequest<OfficeDashboard>(DASHBOARD_ROUTES.OFFICE, { query: params });
}

// Network view's own "period-over-period deltas, network-wide-only
// metrics" (modules.md module C) — the same Performance/volume core set
// RankingRow sorts on, network-wide. No CSI: modules.md/metrics.service.ts
// deliberately never generalize CSI to a network-wide value (its cross-
// office normalization only makes sense scored against one office at a
// time).
export interface NetworkDeltas {
  clientsCount: StatCard;
  opsCount: StatCard;
  revenue: StatCard;
}

export type RankingSortBy = "clientsCount" | "revenue" | "opsCount";

export interface RankingRow {
  officeId: string;
  officeName: string;
  region: string | null;
  clientsCount: number;
  revenue: number;
  opsCount: number;
}

export interface NetworkDashboard {
  period: DashboardPeriod;
  trend: { performance: PerformancePoint[]; qualityOfService: QosPoint[] };
  deltas: NetworkDeltas;
  ranking: RankingRow[];
}

export type GetNetworkDashboardParams = {
  from: string;
  to: string;
  granularity?: Granularity;
  sortBy?: RankingSortBy;
};

export async function getNetworkDashboard(params: GetNetworkDashboardParams): Promise<NetworkDashboard> {
  return apiRequest<NetworkDashboard>(DASHBOARD_ROUTES.NETWORK, { query: params });
}
