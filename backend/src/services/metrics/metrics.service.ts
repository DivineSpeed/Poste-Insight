// Module H's live-SQL query layer (modules.md) — every metric here is
// computed on read, directly against KpiSnapshot, never stored. Ratio
// metrics (complaint/delay rate, revenue per client) and the two averaged
// time fields are SUM-then-divide across raw rows, never an average of
// pre-computed daily ratios/averages — averaging averages across days with
// different client/parcel volumes is the exact correctness trap H's docs
// warn about (a slow day's 100% rate on 5 parcels would wrongly weigh the
// same as a busy day's 2% rate on 500). Every aggregate is cast to
// `double precision` in the SQL itself so $queryRaw returns real JS
// numbers, not the numeric-as-string surprise decimal.js's toJSON()
// already burned this codebase on once (see anomaly.controller.ts).
import { Prisma, PredictionGranularity, PredictionMetric } from "@prisma/client";
import { env } from "../../config/env";
import { prisma } from "../../lib/prisma";
import { addDays, formatDateOnly, subtractDays } from "../../lib/date";

export type Granularity = "daily" | "monthly" | "yearly";

const GRANULARITY_TRUNC: Record<Granularity, string> = {
  daily: "day",
  monthly: "month",
  yearly: "year",
};

export interface PerformanceSeriesPoint {
  periodStart: Date;
  clientsCount: number;
  opsCount: number;
  revenue: number;
}

export interface QosSeriesPoint {
  periodStart: Date;
  avgWaitTimeMin: number | null;
  avgProcessingTimeMin: number | null;
  complaintRatePercent: number | null;
  delayRatePercent: number | null;
  revenuePerClient: number | null;
}

function officeFilter(officeId: string | null): Prisma.Sql {
  return officeId === null ? Prisma.empty : Prisma.sql`AND "officeId" = ${officeId}`;
}

// H's "Performance/volume core set" (clientsCount, opsCount, revenue) —
// shared by the office view's Performance trend chart, the network view's
// aggregate trend, and the ranking table. officeId: null aggregates across
// every office (network-wide), matching computeQosSeries's same convention.
export async function computePerformanceSeries(
  officeId: string | null,
  from: string,
  to: string,
  granularity: Granularity,
): Promise<PerformanceSeriesPoint[]> {
  return prisma.$queryRaw<PerformanceSeriesPoint[]>`
    SELECT
      date_trunc(${GRANULARITY_TRUNC[granularity]}, "periodStart") AS "periodStart",
      SUM("clientsCount")::double precision AS "clientsCount",
      SUM("opsCount")::double precision AS "opsCount",
      SUM("revenue")::double precision AS "revenue"
    FROM "KpiSnapshot"
    WHERE "periodStart" >= ${from}::date AND "periodStart" <= ${to}::date
    ${officeFilter(officeId)}
    GROUP BY 1
    ORDER BY 1
  `;
}

// H's "Quality-of-Service core set" (avg wait/processing time, complaint
// rate, delay rate, revenue per client) — shared by the office view's QoS
// trend chart and the network-average overlay (same query, one call scoped
// to an office, one call with officeId: null). avgWaitTimeMin/
// avgProcessingTimeMin are volume-weighted by clientsCount rather than
// averaged flat across buckets — the source is already a per-day average,
// so a flat average-of-averages would under/overweight low-traffic days.
// A row's avgWaitTimeMin is null exactly when that row's clientsCount is 0
// (API-CONTRACT.md), so the weighted numerator and denominator drop those
// rows together automatically, no separate guard needed. NULLIF guards
// every division's denominator (0 clients/parcels, or a bucket where the
// source never tracked complaints — SUM of an all-NULL column is itself
// NULL, so complaintRatePercent correctly comes back null rather than 0
// for an office that doesn't track complaints, matching H's "never treat
// missing data as 0" rule).
export async function computeQosSeries(
  officeId: string | null,
  from: string,
  to: string,
  granularity: Granularity,
): Promise<QosSeriesPoint[]> {
  return prisma.$queryRaw<QosSeriesPoint[]>`
    SELECT
      date_trunc(${GRANULARITY_TRUNC[granularity]}, "periodStart") AS "periodStart",
      (SUM("avgWaitTimeMin" * "clientsCount") / NULLIF(SUM("clientsCount"), 0))::double precision AS "avgWaitTimeMin",
      (SUM("avgProcessingTimeMin" * "clientsCount") / NULLIF(SUM("clientsCount"), 0))::double precision AS "avgProcessingTimeMin",
      (100.0 * SUM("complaintsCount") / NULLIF(SUM("clientsCount"), 0))::double precision AS "complaintRatePercent",
      (100.0 * SUM("delayedParcelCount") / NULLIF(SUM("parcelVolume"), 0))::double precision AS "delayRatePercent",
      (SUM("revenue") / NULLIF(SUM("clientsCount"), 0))::double precision AS "revenuePerClient"
    FROM "KpiSnapshot"
    WHERE "periodStart" >= ${from}::date AND "periodStart" <= ${to}::date
    ${officeFilter(officeId)}
    GROUP BY 1
    ORDER BY 1
  `;
}

// A fixed, closed set of column identifiers, same reasoning
// RANKING_SORT_COLUMNS documents further down — never derived from request
// input, safe to interpolate into raw SQL.
const KPI_METRIC_COLUMNS: Record<PredictionMetric, Prisma.Sql> = {
  [PredictionMetric.CLIENTS_COUNT]: Prisma.raw(`"clientsCount"`),
  [PredictionMetric.REVENUE]: Prisma.raw(`"revenue"`),
  [PredictionMetric.OPS_COUNT]: Prisma.raw(`"opsCount"`),
};

// H's generic period-over-period delta (class.md: MetricsService.computeDelta).
// null whenever a meaningful percent change can't be computed — no prior
// period's data, or a previous value of exactly 0 (division by zero, and
// "infinite % increase" isn't a useful number to show on a stat card).
export function computeDelta(current: number | null, previous: number | null): number | null {
  if (current === null || previous === null || previous === 0) {
    return null;
  }
  return ((current - previous) / previous) * 100;
}

// --- Stat cards (single current-vs-previous value, not a bucketed series) ---

interface PerformanceAggregate {
  clientsCount: number;
  opsCount: number;
  revenue: number;
}

// Same fields as computePerformanceSeries, no date_trunc bucketing — one row
// for the whole range. COALESCE guards SUM's own NULL-on-zero-rows behavior
// (unlike the bucketed series, a GROUP BY-less query always returns exactly
// one row even when nothing matched) — these are "can be 0" fields per
// API-CONTRACT.md, never a real "no data" null.
async function aggregatePerformance(officeId: string | null, from: string, to: string): Promise<PerformanceAggregate> {
  const [row] = await prisma.$queryRaw<PerformanceAggregate[]>`
    SELECT
      COALESCE(SUM("clientsCount"), 0)::double precision AS "clientsCount",
      COALESCE(SUM("opsCount"), 0)::double precision AS "opsCount",
      COALESCE(SUM("revenue"), 0)::double precision AS "revenue"
    FROM "KpiSnapshot"
    WHERE "periodStart" >= ${from}::date AND "periodStart" <= ${to}::date
    ${officeFilter(officeId)}
  `;
  return row;
}

interface QosAggregate {
  avgWaitTimeMin: number | null;
  avgProcessingTimeMin: number | null;
  complaintRatePercent: number | null;
  delayRatePercent: number | null;
}

// Same shape as computeQosSeries's ratio fields, no bucketing — these stay
// null on no-data (a real "unknown", not COALESCE'd to 0, same reasoning as
// the bucketed series).
async function aggregateQos(officeId: string | null, from: string, to: string): Promise<QosAggregate> {
  const [row] = await prisma.$queryRaw<QosAggregate[]>`
    SELECT
      (SUM("avgWaitTimeMin" * "clientsCount") / NULLIF(SUM("clientsCount"), 0))::double precision AS "avgWaitTimeMin",
      (SUM("avgProcessingTimeMin" * "clientsCount") / NULLIF(SUM("clientsCount"), 0))::double precision AS "avgProcessingTimeMin",
      (100.0 * SUM("complaintsCount") / NULLIF(SUM("clientsCount"), 0))::double precision AS "complaintRatePercent",
      (100.0 * SUM("delayedParcelCount") / NULLIF(SUM("parcelVolume"), 0))::double precision AS "delayRatePercent"
    FROM "KpiSnapshot"
    WHERE "periodStart" >= ${from}::date AND "periodStart" <= ${to}::date
    ${officeFilter(officeId)}
  `;
  return row;
}

// The equal-length period immediately preceding [from, to] — e.g. a 31-day
// current range gets a 31-day previous range ending the day before `from`,
// not a calendar-mismatched "previous month."
function previousPeriod(from: string, to: string): { from: string; to: string } {
  const fromDate = new Date(`${from}T00:00:00Z`);
  const toDate = new Date(`${to}T00:00:00Z`);
  const rangeDays = Math.round((toDate.getTime() - fromDate.getTime()) / 86_400_000) + 1;
  const previousTo = subtractDays(fromDate, 1);
  const previousFrom = subtractDays(previousTo, rangeDays - 1);
  return { from: formatDateOnly(previousFrom), to: formatDateOnly(previousTo) };
}

// --- CSI (Client Satisfaction Index) ----------------------------------------

// Weights per modules.md's CSI formula — sum to 1.0. Complaints weighted
// highest as the only direct feedback signal; delay weighted lowest as the
// most indirect proxy.
const CSI_WEIGHTS = { complaint: 0.4, wait: 0.27, processing: 0.2, delay: 0.13 } as const;

interface OfficeQosForCsi {
  officeId: string;
  avgWait: number | null;
  avgProcessing: number | null;
  complaintRate: number | null;
  delayRate: number | null;
  // Raw sums behind complaintRate/delayRate, kept alongside the rate — the
  // formula still scores on the rate, but the frontend's CSI breakdown
  // (Phase 4's dashboard polish) shows the raw count instead of a rate, to
  // avoid "98% Réclamations" reading like a complaint rate instead of a
  // goodness score.
  complaintsCountSum: number | null;
  delayedParcelCountSum: number | null;
}

// One row per office for the period — CSI needs every office's own
// wait/processing average to compute the cross-office min/max normalization
// terms (modules.md: "the normalization exists to penalize an office that's
// worse than its peers"), even though the result is shown on a single
// office's stat card. Raw fractions here (not the *100 percent form
// aggregateQos/computeQosSeries return), since the CSI formula operates on
// 0-1 scores directly.
async function aggregateQosByOfficeForCsi(from: string, to: string): Promise<OfficeQosForCsi[]> {
  return prisma.$queryRaw<OfficeQosForCsi[]>`
    SELECT
      "officeId",
      (SUM("avgWaitTimeMin" * "clientsCount") / NULLIF(SUM("clientsCount"), 0))::double precision AS "avgWait",
      (SUM("avgProcessingTimeMin" * "clientsCount") / NULLIF(SUM("clientsCount"), 0))::double precision AS "avgProcessing",
      (SUM("complaintsCount")::double precision / NULLIF(SUM("clientsCount"), 0)) AS "complaintRate",
      (SUM("delayedParcelCount")::double precision / NULLIF(SUM("parcelVolume"), 0)) AS "delayRate",
      SUM("complaintsCount")::double precision AS "complaintsCountSum",
      SUM("delayedParcelCount")::double precision AS "delayedParcelCountSum"
    FROM "KpiSnapshot"
    WHERE "periodStart" >= ${from}::date AND "periodStart" <= ${to}::date
    GROUP BY "officeId"
  `;
}

// One term's contribution to CSI, exposed to the frontend (Phase 4's CSI
// breakdown card) rather than staying an internal-only intermediate value —
// `rawValue` is the term's own real-world metric (avg wait/processing
// minutes, raw complaint/delayed-parcel count for the period; null when this
// office's period has no underlying data for it), never the normalized 0-1
// score the formula actually scores on internally — a raw percentage/score
// reads as ambiguous or, for complaints specifically, actively misleading
// ("98% Réclamations" reads like a complaint rate, not a goodness score).
// `weight` is the *renormalized* weight actually applied (0 when the term
// was dropped) — not the fixed 0.40/0.27/0.20/0.13 from CSI_WEIGHTS, since
// that's not what actually drove the final number once a term is missing.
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

export interface CsiResult {
  value: number | null;
  breakdown: CsiBreakdown;
}

const EMPTY_CSI_BREAKDOWN: CsiBreakdown = {
  complaint: { rawValue: null, weight: 0 },
  wait: { rawValue: null, weight: 0 },
  processing: { rawValue: null, weight: 0 },
  delay: { rawValue: null, weight: 0 },
};

// modules.md's CSI formula, including its two documented edge cases:
// max==min across offices (a term's normalization would divide by zero) —
// that term is 1.0 for every office, since nobody's worse than anyone else.
// Missing underlying data (no complaint tracking, zero clientsCount/
// parcelVolume for the whole period) — that term is dropped and the
// remaining weights renormalized proportionally, never treated as 0.
// value is null only when the office has no KpiSnapshot rows at all for the
// period (every term missing, nothing to renormalize against).
export async function computeCsi(officeId: string, from: string, to: string): Promise<CsiResult> {
  const offices = await aggregateQosByOfficeForCsi(from, to);
  const target = offices.find((office) => office.officeId === officeId);
  if (!target) {
    return { value: null, breakdown: EMPTY_CSI_BREAKDOWN };
  }

  const rawScores: Record<keyof CsiBreakdown, number | null> = { complaint: null, wait: null, processing: null, delay: null };

  const waits = offices.map((office) => office.avgWait).filter((value): value is number => value !== null);
  if (target.avgWait !== null && waits.length > 0) {
    const min = Math.min(...waits);
    const max = Math.max(...waits);
    rawScores.wait = max === min ? 1 : 1 - (target.avgWait - min) / (max - min);
  }

  const processings = offices.map((office) => office.avgProcessing).filter((value): value is number => value !== null);
  if (target.avgProcessing !== null && processings.length > 0) {
    const min = Math.min(...processings);
    const max = Math.max(...processings);
    rawScores.processing = max === min ? 1 : 1 - (target.avgProcessing - min) / (max - min);
  }

  // Clamped per modules.md — unlike delay rate, a complaint rate can exceed
  // 100% (more than one complaint per client), which would otherwise push
  // the score negative.
  if (target.complaintRate !== null) {
    rawScores.complaint = Math.min(1, Math.max(0, 1 - target.complaintRate));
  }

  if (target.delayRate !== null) {
    rawScores.delay = 1 - target.delayRate;
  }

  const includedKeys = (Object.keys(rawScores) as (keyof CsiBreakdown)[]).filter((key) => rawScores[key] !== null);
  if (includedKeys.length === 0) {
    return { value: null, breakdown: EMPTY_CSI_BREAKDOWN };
  }
  const totalWeight = includedKeys.reduce((sum, key) => sum + CSI_WEIGHTS[key], 0);

  // The term's own real-world value, shown instead of the normalized score
  // (see CsiTermBreakdown) — complaint/delay are raw counts, not the rates
  // the formula actually scores on internally.
  const rawValuesByKey: Record<keyof CsiBreakdown, number | null> = {
    complaint: target.complaintsCountSum,
    wait: target.avgWait,
    processing: target.avgProcessing,
    delay: target.delayedParcelCountSum,
  };

  const breakdown = {} as CsiBreakdown;
  for (const key of Object.keys(rawScores) as (keyof CsiBreakdown)[]) {
    const score = rawScores[key];
    breakdown[key] = { rawValue: score === null ? null : rawValuesByKey[key], weight: score === null ? 0 : CSI_WEIGHTS[key] / totalWeight };
  }

  const value = 100 * includedKeys.reduce((sum, key) => sum + breakdown[key].weight * (rawScores[key] as number), 0);
  return { value, breakdown };
}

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
  // Not part of modules.md's original module C stat-card list — H's own
  // "single office ratio metrics" menu defines these (ops_count/
  // active_agents_count, clients_count/active_agents_count) but no module
  // ever wired them into a UI until now (added deliberately alongside the
  // CSI breakdown work, not silently). Neutral operational signals, not
  // "higher is better" or "lower is better" — modules.md itself frames them
  // as "operational/business signals, not something a client perceives
  // directly," so the frontend shows their delta un-colored.
  workloadPerAgent: StatCard;
  clientsPerAgent: StatCard;
}

interface WorkloadAggregate {
  workloadPerAgent: number | null;
  clientsPerAgent: number | null;
}

// opsCount/clientsCount/activeAgentsCount are all Postgres `integer`
// columns, so SUM(...) on each returns `bigint` — a bare `bigint / bigint`
// truncates (integer division), and casting the *result* to
// `double precision` afterward can't recover precision already lost. The
// numerator's own SUM must be cast to `double precision` before the
// division runs, same pattern aggregateQosByOfficeForCsi's complaintRate/
// delayRate already use — caught live: 150 ops / 4 agents came back 37, not
// 37.5, until this was fixed.
async function aggregateWorkload(officeId: string | null, from: string, to: string): Promise<WorkloadAggregate> {
  const [row] = await prisma.$queryRaw<WorkloadAggregate[]>`
    SELECT
      (SUM("opsCount")::double precision / NULLIF(SUM("activeAgentsCount"), 0)) AS "workloadPerAgent",
      (SUM("clientsCount")::double precision / NULLIF(SUM("activeAgentsCount"), 0)) AS "clientsPerAgent"
    FROM "KpiSnapshot"
    WHERE "periodStart" >= ${from}::date AND "periodStart" <= ${to}::date
    ${officeFilter(officeId)}
  `;
  return row;
}

function toStatCard(value: number | null, previousValue: number | null): StatCard {
  return { value, previousValue, deltaPercent: computeDelta(value, previousValue) };
}

export interface StatCardsResult {
  statCards: StatCards;
  // The current period's CSI breakdown only — a "previous period breakdown"
  // isn't needed anywhere (Phase 4's CSI card explains the current number,
  // not a historical one).
  csiBreakdown: CsiBreakdown;
  // The equal-length immediately-preceding range every delta above was
  // actually computed against (previousPeriod below) — exposed so the
  // frontend can show what "vs previous period" concretely means instead of
  // leaving it implicit (Phase 3's dashboard polish).
  previousPeriod: { from: string; to: string };
}

// modules.md's module C stat-card list (clients, ops, revenue, wait time,
// processing time, delay rate, CSI) plus workload/clients per agent (see
// StatCards' own note). Each current/previous pair comes from the
// equal-length immediately-preceding period (previousPeriod above).
export async function computeStatCards(officeId: string, from: string, to: string): Promise<StatCardsResult> {
  const previous = previousPeriod(from, to);

  const [currentPerf, previousPerf, currentQos, previousQos, currentCsi, previousCsi, currentWorkload, previousWorkload] = await Promise.all([
    aggregatePerformance(officeId, from, to),
    aggregatePerformance(officeId, previous.from, previous.to),
    aggregateQos(officeId, from, to),
    aggregateQos(officeId, previous.from, previous.to),
    computeCsi(officeId, from, to),
    computeCsi(officeId, previous.from, previous.to),
    aggregateWorkload(officeId, from, to),
    aggregateWorkload(officeId, previous.from, previous.to),
  ]);

  return {
    statCards: {
      clientsCount: toStatCard(currentPerf.clientsCount, previousPerf.clientsCount),
      opsCount: toStatCard(currentPerf.opsCount, previousPerf.opsCount),
      revenue: toStatCard(currentPerf.revenue, previousPerf.revenue),
      avgWaitTimeMin: toStatCard(currentQos.avgWaitTimeMin, previousQos.avgWaitTimeMin),
      avgProcessingTimeMin: toStatCard(currentQos.avgProcessingTimeMin, previousQos.avgProcessingTimeMin),
      delayRatePercent: toStatCard(currentQos.delayRatePercent, previousQos.delayRatePercent),
      csi: toStatCard(currentCsi.value, previousCsi.value),
      workloadPerAgent: toStatCard(currentWorkload.workloadPerAgent, previousWorkload.workloadPerAgent),
      clientsPerAgent: toStatCard(currentWorkload.clientsPerAgent, previousWorkload.clientsPerAgent),
    },
    csiBreakdown: currentCsi.breakdown,
    previousPeriod: previous,
  };
}

export interface NetworkDeltas {
  clientsCount: StatCard;
  opsCount: StatCard;
  revenue: StatCard;
}

export interface NetworkDeltasResult {
  deltas: NetworkDeltas;
  // Mirrors StatCardsResult's own previousPeriod exactly — the equal-length
  // immediately-preceding range these deltas were computed against, exposed
  // for the same reason (so the frontend can show what "vs previous period"
  // concretely means instead of leaving it implicit). Not generalizing this
  // to CSI: CSI itself stays a single-office-only concept (see below), this
  // is only about exposing the same previousPeriod field both results
  // already compute internally.
  previousPeriod: { from: string; to: string };
}

// Network view's own "period-over-period deltas, network-wide-only
// metrics" (modules.md module C) — the same Performance/volume core set
// computeRanking sorts on, aggregated across every office (officeId: null)
// instead of per-office. Deliberately not computeStatCards with
// officeId: null: CSI is a single-office concept (its own cross-office
// normalization only makes sense scored against one office at a time), and
// module C never lists a network-wide CSI, so reusing computeStatCards here
// would force a meaningless field rather than actually generalizing it.
export async function computeNetworkDeltas(from: string, to: string): Promise<NetworkDeltasResult> {
  const previous = previousPeriod(from, to);

  const [current, previousAgg] = await Promise.all([aggregatePerformance(null, from, to), aggregatePerformance(null, previous.from, previous.to)]);

  return {
    deltas: {
      clientsCount: toStatCard(current.clientsCount, previousAgg.clientsCount),
      opsCount: toStatCard(current.opsCount, previousAgg.opsCount),
      revenue: toStatCard(current.revenue, previousAgg.revenue),
    },
    previousPeriod: previous,
  };
}

// --- Peak activity -----------------------------------------------------------

export interface PeakActivityPoint {
  /** Postgres EXTRACT(DOW ...): 0 = Sunday .. 6 = Saturday. */
  dayOfWeek: number;
  opsCount: number;
}

// Day-of-week only — KpiSnapshot never holds hourly rows (F polls /kpis at
// daily granularity only; periodStart is @db.Date), so the hourly-heatmap
// path API-CONTRACT.md/modules.md describe can never actually be fed by
// this cache. opsCount is the activity signal (counter/staffing workload —
// the same framing module D uses for why ops volume gets forecasted),
// summed per weekday across the requested range. Office-scoped only — the
// network view has no peak-activity chart (modules.md).
export async function computePeakActivity(officeId: string, from: string, to: string): Promise<PeakActivityPoint[]> {
  return prisma.$queryRaw<PeakActivityPoint[]>`
    SELECT
      EXTRACT(DOW FROM "periodStart")::integer AS "dayOfWeek",
      SUM("opsCount")::double precision AS "opsCount"
    FROM "KpiSnapshot"
    WHERE "officeId" = ${officeId} AND "periodStart" >= ${from}::date AND "periodStart" <= ${to}::date
    GROUP BY 1
    ORDER BY 1
  `;
}

// --- Office ranking ----------------------------------------------------------

export type RankingSortBy = "clientsCount" | "revenue" | "opsCount";

// Fixed, closed set of column identifiers — never derived from request
// input beyond selecting one of these three keys, so interpolating the
// resulting Prisma.Sql into the query text carries no injection risk (same
// reasoning bulkUpsert.ts documents for its own Prisma.raw table/column
// names).
const RANKING_SORT_COLUMNS: Record<RankingSortBy, Prisma.Sql> = {
  clientsCount: Prisma.raw(`"clientsCount"`),
  revenue: Prisma.raw(`"revenue"`),
  opsCount: Prisma.raw(`"opsCount"`),
};

export interface RankingRow {
  officeId: string;
  officeName: string;
  region: string | null;
  clientsCount: number;
  revenue: number;
  opsCount: number;
}

// H's "Performance/volume core set" ranking — "who's doing more," a
// different question from the QoS-based network-average comparison above.
export async function computeRanking(from: string, to: string, sortBy: RankingSortBy = "revenue"): Promise<RankingRow[]> {
  return prisma.$queryRaw<RankingRow[]>`
    SELECT
      k."officeId" AS "officeId",
      o."name" AS "officeName",
      o."region" AS "region",
      COALESCE(SUM(k."clientsCount"), 0)::double precision AS "clientsCount",
      COALESCE(SUM(k."revenue"), 0)::double precision AS "revenue",
      COALESCE(SUM(k."opsCount"), 0)::double precision AS "opsCount"
    FROM "KpiSnapshot" k
    JOIN "Office" o ON o."id" = k."officeId"
    WHERE k."periodStart" >= ${from}::date AND k."periodStart" <= ${to}::date
    GROUP BY k."officeId", o."name", o."region"
    ORDER BY ${RANKING_SORT_COLUMNS[sortBy]} DESC
  `;
}

// --- Predicted change/decline signal -----------------------------------------

export interface PredictedChangeSignal {
  predictedValue: number | null;
  baselineValue: number | null;
  changePercent: number | null;
}

// H's predicted-change/decline signal (modules.md), generalized to all three
// predicted metrics — feeds D's per-tab stat cards. officeId: null
// aggregates across every office, same convention every other function in
// this file already uses.
//
// A rolling PREDICTION_DAILY_WINDOW_DAYS window on both sides, not a
// calendar-month comparison — deliberately revised after live testing
// showed calendar months bias the result: comparing raw sums across
// months of different lengths (e.g. a 31-day baseline vs a 30-day
// forecast month) is a built-in few-percent skew that has nothing to do
// with any real trend, and it affects every office identically regardless
// of archetype. A fixed-length window on both sides has no such asymmetry
// by construction, whichever calendar days it happens to land on.
// predictedValue sums every stored DAILY PredictionSnapshot row (no date
// filter needed — the DAILY grain already *is* exactly the next
// PREDICTION_DAILY_WINDOW_DAYS days, by prediction.service.ts's own
// contract) — safe to sum even though summing a *confidence band* wouldn't
// be (linearity of expectation covers a plain point value regardless of
// day-to-day correlation, the same reasoning mock-bi-api's own
// aggregatePredictionRows.ts documents for its predicted_value field).
// baselineValue reuses previousPeriod() — the exact same "equal-length
// immediately-preceding range" helper the stat-card deltas already use,
// just pointed at the forecast's own window instead of an arbitrary
// dashboard date range.
export async function computePredictedChangeSignal(officeId: string | null, metric: PredictionMetric): Promise<PredictedChangeSignal> {
  const today = new Date();
  const forecastWindow = { from: formatDateOnly(today), to: formatDateOnly(addDays(today, env.PREDICTION_DAILY_WINDOW_DAYS - 1)) };
  const baselineWindow = previousPeriod(forecastWindow.from, forecastWindow.to);

  const [predictedRow] = await prisma.$queryRaw<{ predictedValue: number | null }[]>`
    SELECT SUM("predictedValue")::double precision AS "predictedValue"
    FROM "PredictionSnapshot"
    WHERE "granularity" = ${PredictionGranularity.DAILY}::"PredictionGranularity"
      AND "metric" = ${metric}::"PredictionMetric"
    ${officeFilter(officeId)}
  `;

  const [baselineRow] = await prisma.$queryRaw<{ baselineValue: number | null }[]>`
    SELECT SUM(${KPI_METRIC_COLUMNS[metric]})::double precision AS "baselineValue"
    FROM "KpiSnapshot"
    WHERE "periodStart" >= ${baselineWindow.from}::date AND "periodStart" <= ${baselineWindow.to}::date
    ${officeFilter(officeId)}
  `;

  const predictedValue = predictedRow?.predictedValue ?? null;
  const baselineValue = baselineRow?.baselineValue ?? null;

  return { predictedValue, baselineValue, changePercent: computeDelta(predictedValue, baselineValue) };
}

export interface PredictedChangeRankingRow {
  officeId: string;
  officeName: string;
  region: string | null;
  predictedValue: number;
  baselineValue: number | null;
  changePercent: number | null;
}

// Same predicted-change signal as computePredictedChangeSignal above, but
// broken out per office instead of aggregated across the network — feeds
// the network forecast view's leaderboard (module D, Phase 3C: top
// predicted-growth / top predicted-decline offices). Same rolling-window
// definition, same two queries, just GROUP BY officeId instead of an
// officeFilter — every office in one round trip rather than N calls to
// computePredictedChangeSignal. Sorted by changePercent descending (nulls
// — no baseline data for that office — sort last); the caller reads from
// either end for "top growth" vs "top decline."
export async function computePredictedChangeRanking(metric: PredictionMetric): Promise<PredictedChangeRankingRow[]> {
  const today = new Date();
  const forecastWindow = { from: formatDateOnly(today), to: formatDateOnly(addDays(today, env.PREDICTION_DAILY_WINDOW_DAYS - 1)) };
  const baselineWindow = previousPeriod(forecastWindow.from, forecastWindow.to);

  const [predictedRows, baselineRows] = await Promise.all([
    prisma.$queryRaw<{ officeId: string; officeName: string; region: string | null; predictedValue: number }[]>`
      SELECT p."officeId" AS "officeId", o."name" AS "officeName", o."region" AS "region", SUM(p."predictedValue")::double precision AS "predictedValue"
      FROM "PredictionSnapshot" p
      JOIN "Office" o ON o."id" = p."officeId"
      WHERE p."granularity" = ${PredictionGranularity.DAILY}::"PredictionGranularity" AND p."metric" = ${metric}::"PredictionMetric"
      GROUP BY p."officeId", o."name", o."region"
    `,
    prisma.$queryRaw<{ officeId: string; baselineValue: number }[]>`
      SELECT k."officeId" AS "officeId", SUM(${KPI_METRIC_COLUMNS[metric]})::double precision AS "baselineValue"
      FROM "KpiSnapshot" k
      WHERE k."periodStart" >= ${baselineWindow.from}::date AND k."periodStart" <= ${baselineWindow.to}::date
      GROUP BY k."officeId"
    `,
  ]);

  const baselineByOffice = new Map(baselineRows.map((row) => [row.officeId, row.baselineValue]));

  return predictedRows
    .map((row) => {
      const baselineValue = baselineByOffice.get(row.officeId) ?? null;
      return {
        officeId: row.officeId,
        officeName: row.officeName,
        region: row.region,
        predictedValue: row.predictedValue,
        baselineValue,
        changePercent: computeDelta(row.predictedValue, baselineValue),
      };
    })
    .sort((a, b) => (b.changePercent ?? -Infinity) - (a.changePercent ?? -Infinity));
}
