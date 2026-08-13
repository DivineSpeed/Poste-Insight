import { PredictionGranularity, PredictionMetric } from "@prisma/client";
import { beforeEach, describe, expect, it } from "vitest";
import { env } from "../../config/env";
import { addDays, formatDateOnly, subtractDays } from "../../lib/date";
import { prisma } from "../../lib/prisma";
import { resetDatabase } from "../../test/resetDatabase";
import { syncOfficesFromBiApi } from "../office/office.service";
import {
  computeCsi,
  computeDelta,
  computeNetworkDeltas,
  computePeakActivity,
  computePerformanceSeries,
  computePredictedChangeRanking,
  computePredictedChangeSignal,
  computeQosSeries,
  computeRanking,
  computeStatCards,
} from "./metrics.service";

// KpiSnapshot.officeId is a real FK to Office, same dependency
// kpi.service.test.ts already respects.
beforeEach(async () => {
  await resetDatabase();
  await syncOfficesFromBiApi();
});

interface SnapshotOverrides {
  officeId: string;
  periodStart: string;
  clientsCount?: number;
  opsCount?: number;
  revenue?: number;
  avgWaitTimeMin?: number | null;
  avgProcessingTimeMin?: number | null;
  parcelVolume?: number;
  delayedParcelCount?: number;
  complaintsCount?: number | null;
  activeAgentsCount?: number;
}

function snapshot(overrides: SnapshotOverrides) {
  return prisma.kpiSnapshot.create({
    data: {
      officeId: overrides.officeId,
      periodStart: new Date(overrides.periodStart),
      clientsCount: overrides.clientsCount ?? 0,
      opsCount: overrides.opsCount ?? 0,
      revenue: overrides.revenue ?? 0,
      avgWaitTimeMin: overrides.avgWaitTimeMin ?? null,
      avgProcessingTimeMin: overrides.avgProcessingTimeMin ?? null,
      parcelVolume: overrides.parcelVolume ?? 0,
      avgParcelDelayDays: null,
      delayedParcelCount: overrides.delayedParcelCount ?? 0,
      activeAgentsCount: overrides.activeAgentsCount ?? 1,
      complaintsCount: overrides.complaintsCount ?? null,
    },
  });
}

describe("computePerformanceSeries", () => {
  it("buckets by day and only sums the requested office's rows", async () => {
    await snapshot({ officeId: "bureau-001", periodStart: "2026-01-01", clientsCount: 100, opsCount: 150, revenue: 1000 });
    await snapshot({ officeId: "bureau-001", periodStart: "2026-01-02", clientsCount: 200, opsCount: 250, revenue: 2000 });
    // Another office, same range — must not leak into bureau-001's series.
    await snapshot({ officeId: "bureau-002", periodStart: "2026-01-01", clientsCount: 999, opsCount: 999, revenue: 9999 });

    const series = await computePerformanceSeries("bureau-001", "2026-01-01", "2026-01-02", "daily");

    expect(series).toHaveLength(2);
    expect(series[0]).toMatchObject({ clientsCount: 100, opsCount: 150, revenue: 1000 });
    expect(series[1]).toMatchObject({ clientsCount: 200, opsCount: 250, revenue: 2000 });
  });

  it("sums across every office when officeId is null (network-wide)", async () => {
    await snapshot({ officeId: "bureau-001", periodStart: "2026-01-01", clientsCount: 100, opsCount: 150, revenue: 1000 });
    await snapshot({ officeId: "bureau-002", periodStart: "2026-01-01", clientsCount: 50, opsCount: 80, revenue: 500 });

    const series = await computePerformanceSeries(null, "2026-01-01", "2026-01-01", "daily");

    expect(series).toHaveLength(1);
    expect(series[0]).toMatchObject({ clientsCount: 150, opsCount: 230, revenue: 1500 });
  });

  it("aggregates multiple daily rows into one monthly bucket", async () => {
    await snapshot({ officeId: "bureau-001", periodStart: "2026-01-05", clientsCount: 100, opsCount: 100, revenue: 100 });
    await snapshot({ officeId: "bureau-001", periodStart: "2026-01-20", clientsCount: 200, opsCount: 200, revenue: 200 });

    const series = await computePerformanceSeries("bureau-001", "2026-01-01", "2026-01-31", "monthly");

    expect(series).toHaveLength(1);
    expect(series[0]).toMatchObject({ clientsCount: 300, opsCount: 300, revenue: 300 });
  });
});

describe("computeQosSeries", () => {
  it("volume-weights avgWaitTimeMin/avgProcessingTimeMin by clientsCount instead of a flat average", async () => {
    await snapshot({ officeId: "bureau-001", periodStart: "2026-01-01", clientsCount: 100, avgWaitTimeMin: 10, avgProcessingTimeMin: 4 });
    await snapshot({ officeId: "bureau-001", periodStart: "2026-01-02", clientsCount: 300, avgWaitTimeMin: 30, avgProcessingTimeMin: 8 });

    const series = await computeQosSeries("bureau-001", "2026-01-01", "2026-01-31", "monthly");

    expect(series).toHaveLength(1);
    // Weighted: (10*100 + 30*300) / 400 = 25 — a flat average would wrongly give 20.
    expect(series[0].avgWaitTimeMin).toBeCloseTo(25);
    // Weighted: (4*100 + 8*300) / 400 = 7.
    expect(series[0].avgProcessingTimeMin).toBeCloseTo(7);
  });

  it("excludes a zero-client row from the weighted average rather than pulling it toward null", async () => {
    await snapshot({ officeId: "bureau-001", periodStart: "2026-01-01", clientsCount: 100, avgWaitTimeMin: 10 });
    await snapshot({ officeId: "bureau-001", periodStart: "2026-01-02", clientsCount: 0, avgWaitTimeMin: null });

    const series = await computeQosSeries("bureau-001", "2026-01-01", "2026-01-31", "monthly");

    expect(series[0].avgWaitTimeMin).toBeCloseTo(10);
  });

  it("returns null complaintRatePercent when complaintsCount was never tracked, not 0", async () => {
    await snapshot({ officeId: "bureau-001", periodStart: "2026-01-01", clientsCount: 100, complaintsCount: null });

    const series = await computeQosSeries("bureau-001", "2026-01-01", "2026-01-31", "monthly");

    expect(series[0].complaintRatePercent).toBeNull();
  });

  it("computes delayRatePercent as a percentage", async () => {
    await snapshot({ officeId: "bureau-001", periodStart: "2026-01-01", parcelVolume: 50, delayedParcelCount: 5 });

    const series = await computeQosSeries("bureau-001", "2026-01-01", "2026-01-31", "monthly");

    expect(series[0].delayRatePercent).toBeCloseTo(10);
  });

  it("returns null delayRatePercent when parcelVolume is 0, instead of dividing by zero", async () => {
    await snapshot({ officeId: "bureau-001", periodStart: "2026-01-01", parcelVolume: 0, delayedParcelCount: 0 });

    const series = await computeQosSeries("bureau-001", "2026-01-01", "2026-01-31", "monthly");

    expect(series[0].delayRatePercent).toBeNull();
  });
});

describe("computeCsi", () => {
  it("computes the weighted formula against all four terms", async () => {
    // Office A (target): wait 20 (mid), processing 10 (mid), complaint rate
    // 5% -> score .95, delay rate 10% -> score .9.
    await snapshot({ officeId: "bureau-001", periodStart: "2026-01-01", clientsCount: 100, avgWaitTimeMin: 20, avgProcessingTimeMin: 10, complaintsCount: 5, parcelVolume: 50, delayedParcelCount: 5 });
    // Office B: best wait/processing in the network (sets the min).
    await snapshot({ officeId: "bureau-002", periodStart: "2026-01-01", clientsCount: 100, avgWaitTimeMin: 10, avgProcessingTimeMin: 5, complaintsCount: 0, parcelVolume: 50, delayedParcelCount: 0 });
    // Office C: worst wait/processing in the network (sets the max).
    await snapshot({ officeId: "bureau-003", periodStart: "2026-01-01", clientsCount: 100, avgWaitTimeMin: 30, avgProcessingTimeMin: 15, complaintsCount: 10, parcelVolume: 50, delayedParcelCount: 10 });

    const csi = await computeCsi("bureau-001", "2026-01-01", "2026-01-01");

    // wait_score = 1-(20-10)/(30-10) = 0.5, processing_score = 1-(10-5)/(15-5) = 0.5
    // CSI = 100*(0.40*0.95 + 0.27*0.5 + 0.20*0.5 + 0.13*0.9) = 73.2
    expect(csi.value).toBeCloseTo(73.2);
    // Breakdown exposes each term's own raw value (never the normalized
    // score the formula scores on internally — see CsiTermBreakdown), at
    // their full (nothing renormalized) weights, since all four terms were
    // available. Complaint/delay are raw counts, wait/processing raw minutes.
    expect(csi.breakdown.complaint).toEqual({ rawValue: 5, weight: 0.4 });
    expect(csi.breakdown.wait.rawValue).toBeCloseTo(20);
    expect(csi.breakdown.wait.weight).toBeCloseTo(0.27);
    expect(csi.breakdown.processing.rawValue).toBeCloseTo(10);
    expect(csi.breakdown.delay.rawValue).toBeCloseTo(5);
  });

  it("scores a term 1.0 when every office ties (max == min), instead of dividing by zero", async () => {
    // Only office in the period — trivially its own min and max.
    await snapshot({ officeId: "bureau-001", periodStart: "2026-01-01", clientsCount: 100, avgWaitTimeMin: 999, avgProcessingTimeMin: 999, complaintsCount: 0, parcelVolume: 50, delayedParcelCount: 0 });

    const csi = await computeCsi("bureau-001", "2026-01-01", "2026-01-01");

    // wait_score = processing_score = 1, complaint_score = delay_score = 1 -> CSI = 100.
    // The tie only affects the internal score (both terms still 1.0
    // internally) — the exposed rawValue stays the office's own real number.
    expect(csi.value).toBeCloseTo(100);
    expect(csi.breakdown.wait.rawValue).toBe(999);
    expect(csi.breakdown.processing.rawValue).toBe(999);
  });

  it("drops a term with no underlying data and renormalizes the remaining weights, instead of treating it as 0", async () => {
    // Target: complaintsCount never tracked (null), worst wait/processing.
    await snapshot({ officeId: "bureau-001", periodStart: "2026-01-01", clientsCount: 100, avgWaitTimeMin: 20, avgProcessingTimeMin: 10, complaintsCount: null, parcelVolume: 50, delayedParcelCount: 5 });
    await snapshot({ officeId: "bureau-002", periodStart: "2026-01-01", clientsCount: 100, avgWaitTimeMin: 10, avgProcessingTimeMin: 5, complaintsCount: 0, parcelVolume: 50, delayedParcelCount: 0 });

    const csi = await computeCsi("bureau-001", "2026-01-01", "2026-01-01");

    // wait_score = processing_score = 0 (bureau-001 is the max of a 2-office range), delay_score = 0.9.
    // Complaint term (weight .40) dropped; remaining weights .27+.20+.13=.60 renormalized.
    // CSI = 100 * (.13/.60) * 0.9 = 19.5
    expect(csi.value).toBeCloseTo(19.5);
    // Breakdown makes the drop explicit, rather than silently omitting the
    // term — rawValue AND weight both reflect "this term didn't count."
    expect(csi.breakdown.complaint).toEqual({ rawValue: null, weight: 0 });
    // Delay's weight was renormalized from .13 up to .13/.60 ≈ .2167, since
    // complaint's .40 share got redistributed among the remaining 3 terms.
    expect(csi.breakdown.delay.weight).toBeCloseTo(0.13 / 0.6);
  });

  it("returns a null value and an empty breakdown when the office has no rows at all for the period", async () => {
    await snapshot({ officeId: "bureau-002", periodStart: "2026-01-01", clientsCount: 100 });

    const csi = await computeCsi("bureau-001", "2026-01-01", "2026-01-01");

    expect(csi.value).toBeNull();
    expect(csi.breakdown.complaint.rawValue).toBeNull();
  });
});

describe("computeStatCards", () => {
  it("compares the current range against the equal-length immediately-preceding range, excluding rows just outside either boundary", async () => {
    // Previous period should resolve to 2026-01-30..2026-01-31 (2 days,
    // matching the 2-day current range) — decoys placed one day outside
    // each boundary must not be counted.
    await snapshot({ officeId: "bureau-001", periodStart: "2026-01-29", clientsCount: 99_999 }); // decoy: before previous range
    await snapshot({ officeId: "bureau-001", periodStart: "2026-01-30", clientsCount: 50 });
    await snapshot({ officeId: "bureau-001", periodStart: "2026-01-31", clientsCount: 50 });
    await snapshot({ officeId: "bureau-001", periodStart: "2026-02-01", clientsCount: 80 });
    await snapshot({ officeId: "bureau-001", periodStart: "2026-02-02", clientsCount: 80 });
    await snapshot({ officeId: "bureau-001", periodStart: "2026-02-03", clientsCount: 99_999 }); // decoy: after current range

    const { statCards, previousPeriod } = await computeStatCards("bureau-001", "2026-02-01", "2026-02-02");

    expect(statCards.clientsCount.value).toBe(160);
    expect(statCards.clientsCount.previousValue).toBe(100);
    expect(statCards.clientsCount.deltaPercent).toBeCloseTo(60);
    // The exact range every delta above was computed against — exposed so
    // the frontend can show what "vs previous period" concretely means.
    expect(previousPeriod).toEqual({ from: "2026-01-30", to: "2026-01-31" });
  });

  it("wires the csi stat card and csiBreakdown to the same computeCsi computation", async () => {
    await snapshot({ officeId: "bureau-001", periodStart: "2026-02-01", clientsCount: 100, avgWaitTimeMin: 10, avgProcessingTimeMin: 5, complaintsCount: 0, parcelVolume: 50, delayedParcelCount: 0 });

    const { statCards, csiBreakdown } = await computeStatCards("bureau-001", "2026-02-01", "2026-02-01");
    const expected = await computeCsi("bureau-001", "2026-02-01", "2026-02-01");

    expect(statCards.csi.value).toBeCloseTo(expected.value!);
    // No prior-period rows at all -> previous CSI is null -> no delta.
    expect(statCards.csi.previousValue).toBeNull();
    expect(statCards.csi.deltaPercent).toBeNull();
    expect(csiBreakdown).toEqual(expected.breakdown);
  });

  it("computes workloadPerAgent and clientsPerAgent per active agent, without integer-division truncation", async () => {
    // Deliberately non-evenly-divisible (150/4 = 37.5, 100/4 = 25) — Postgres
    // truncates a bare bigint/bigint division (both SUM(opsCount) and
    // SUM(activeAgentsCount) are integer columns), so a fixture that divides
    // evenly wouldn't have caught the bug this regression-tests.
    await snapshot({ officeId: "bureau-001", periodStart: "2026-02-01", clientsCount: 100, opsCount: 150, activeAgentsCount: 4 });

    const { statCards } = await computeStatCards("bureau-001", "2026-02-01", "2026-02-01");

    expect(statCards.workloadPerAgent.value).toBeCloseTo(37.5);
    expect(statCards.clientsPerAgent.value).toBeCloseTo(25);
  });
});

describe("computePeakActivity", () => {
  it("sums opsCount per weekday across the range, merging dates 7 days apart into the same bucket", async () => {
    const weekday1 = new Date("2026-02-02T00:00:00Z").getUTCDay();
    const weekday2 = new Date("2026-02-03T00:00:00Z").getUTCDay();

    await snapshot({ officeId: "bureau-001", periodStart: "2026-02-02", opsCount: 100 });
    await snapshot({ officeId: "bureau-001", periodStart: "2026-02-09", opsCount: 50 }); // same weekday, 7 days later
    await snapshot({ officeId: "bureau-001", periodStart: "2026-02-03", opsCount: 30 }); // different weekday

    const peakActivity = await computePeakActivity("bureau-001", "2026-02-02", "2026-02-09");

    expect(peakActivity).toContainEqual({ dayOfWeek: weekday1, opsCount: 150 });
    expect(peakActivity).toContainEqual({ dayOfWeek: weekday2, opsCount: 30 });
  });
});

describe("computeRanking", () => {
  it("sums clients/revenue/ops per office, sorts by the requested field, and joins the office's name/region", async () => {
    await snapshot({ officeId: "bureau-001", periodStart: "2026-01-01", clientsCount: 100, revenue: 500, opsCount: 300 });
    await snapshot({ officeId: "bureau-002", periodStart: "2026-01-01", clientsCount: 300, revenue: 200, opsCount: 100 });
    await snapshot({ officeId: "bureau-003", periodStart: "2026-01-01", clientsCount: 200, revenue: 800, opsCount: 200 });

    const byRevenue = await computeRanking("2026-01-01", "2026-01-01", "revenue");
    expect(byRevenue.map((row) => row.officeId)).toEqual(["bureau-003", "bureau-001", "bureau-002"]);

    const byClients = await computeRanking("2026-01-01", "2026-01-01", "clientsCount");
    expect(byClients.map((row) => row.officeId)).toEqual(["bureau-002", "bureau-003", "bureau-001"]);

    const office = await prisma.office.findUniqueOrThrow({ where: { id: "bureau-001" } });
    const row = byRevenue.find((r) => r.officeId === "bureau-001")!;
    expect(row.officeName).toBe(office.name);
    expect(row.region).toBe(office.region);
  });

  it("defaults to sorting by revenue when sortBy is omitted", async () => {
    await snapshot({ officeId: "bureau-001", periodStart: "2026-01-01", revenue: 100 });
    await snapshot({ officeId: "bureau-002", periodStart: "2026-01-01", revenue: 200 });

    const ranking = await computeRanking("2026-01-01", "2026-01-01");

    expect(ranking.map((row) => row.officeId)).toEqual(["bureau-002", "bureau-001"]);
  });
});

describe("computeNetworkDeltas", () => {
  it("sums performance across every office and compares against the equal-length immediately-preceding range", async () => {
    await snapshot({ officeId: "bureau-001", periodStart: "2026-01-31", clientsCount: 50 });
    await snapshot({ officeId: "bureau-002", periodStart: "2026-01-31", clientsCount: 50 });
    await snapshot({ officeId: "bureau-001", periodStart: "2026-02-01", clientsCount: 80 });
    await snapshot({ officeId: "bureau-002", periodStart: "2026-02-01", clientsCount: 80 });

    const { deltas, previousPeriod } = await computeNetworkDeltas("2026-02-01", "2026-02-01");

    expect(deltas.clientsCount.value).toBe(160);
    expect(deltas.clientsCount.previousValue).toBe(100);
    expect(deltas.clientsCount.deltaPercent).toBeCloseTo(60);
    // Same field/shape as computeStatCards's own previousPeriod — exposed
    // for the same reason (dashboard.controller.ts's period.previous).
    expect(previousPeriod).toEqual({ from: "2026-01-31", to: "2026-01-31" });
  });
});

describe("computeDelta", () => {
  it("computes a positive percent change", () => {
    expect(computeDelta(150, 100)).toBeCloseTo(50);
  });

  it("computes a negative percent change", () => {
    expect(computeDelta(50, 100)).toBeCloseTo(-50);
  });

  it("returns null when previous is 0", () => {
    expect(computeDelta(50, 0)).toBeNull();
  });

  it("returns null when either value is null", () => {
    expect(computeDelta(null, 100)).toBeNull();
    expect(computeDelta(50, null)).toBeNull();
  });
});

describe("computePredictedChangeSignal", () => {
  // Dates computed relative to "now" (CLAUDE.md §5) rather than typed as
  // literals — the signal itself is relative to today, so a hardcoded date
  // fixture would go stale. Rolling PREDICTION_DAILY_WINDOW_DAYS window on
  // both sides (Phase 3C — revised from a calendar-month comparison after
  // live testing showed that comparing raw sums across months of different
  // lengths is a built-in few-percent skew unrelated to any real trend).
  const today = new Date();
  const forecastFrom = formatDateOnly(today);
  const forecastTo = formatDateOnly(addDays(today, env.PREDICTION_DAILY_WINDOW_DAYS - 1));
  const baselineTo = formatDateOnly(subtractDays(today, 1));
  const baselineFrom = formatDateOnly(subtractDays(today, env.PREDICTION_DAILY_WINDOW_DAYS));

  function predictionSnapshot(overrides: {
    officeId: string;
    periodStart: string;
    predictedValue: number;
    metric?: PredictionMetric;
    granularity?: PredictionGranularity;
  }) {
    return prisma.predictionSnapshot.create({
      data: {
        officeId: overrides.officeId,
        periodStart: new Date(overrides.periodStart),
        metric: overrides.metric ?? PredictionMetric.CLIENTS_COUNT,
        granularity: overrides.granularity ?? PredictionGranularity.DAILY,
        predictedValue: overrides.predictedValue,
      },
    });
  }

  it("sums every stored DAILY prediction row against the immediately-preceding equal-length KPI window", async () => {
    // Boundary rows on both ends of the baseline window — proves it's
    // inclusive on both sides, not just summing whatever lands mid-window.
    await snapshot({ officeId: "bureau-001", periodStart: baselineFrom, clientsCount: 120 });
    await snapshot({ officeId: "bureau-001", periodStart: baselineTo, clientsCount: 80 });
    await predictionSnapshot({ officeId: "bureau-001", periodStart: forecastFrom, predictedValue: 150 });
    await predictionSnapshot({ officeId: "bureau-001", periodStart: forecastTo, predictedValue: 100 });

    const signal = await computePredictedChangeSignal("bureau-001", PredictionMetric.CLIENTS_COUNT);

    expect(signal.baselineValue).toBe(200);
    expect(signal.predictedValue).toBe(250);
    expect(signal.changePercent).toBeCloseTo(25);
  });

  it("ignores MONTHLY rows entirely — only the DAILY grain feeds this signal now", async () => {
    await predictionSnapshot({ officeId: "bureau-001", periodStart: forecastFrom, predictedValue: 100, granularity: PredictionGranularity.MONTHLY });
    await predictionSnapshot({ officeId: "bureau-001", periodStart: forecastFrom, predictedValue: 50, granularity: PredictionGranularity.DAILY });

    const signal = await computePredictedChangeSignal("bureau-001", PredictionMetric.CLIENTS_COUNT);

    expect(signal.predictedValue).toBe(50);
  });

  it("returns a null baseline (and null changePercent) when the preceding window has no KPI data", async () => {
    await predictionSnapshot({ officeId: "bureau-001", periodStart: forecastFrom, predictedValue: 250 });

    const signal = await computePredictedChangeSignal("bureau-001", PredictionMetric.CLIENTS_COUNT);

    expect(signal.predictedValue).toBe(250);
    expect(signal.baselineValue).toBeNull();
    expect(signal.changePercent).toBeNull();
  });

  it("aggregates across every office when officeId is null", async () => {
    await snapshot({ officeId: "bureau-001", periodStart: baselineFrom, revenue: 100 });
    await snapshot({ officeId: "bureau-002", periodStart: baselineFrom, revenue: 200 });
    await predictionSnapshot({ officeId: "bureau-001", periodStart: forecastFrom, predictedValue: 150, metric: PredictionMetric.REVENUE });
    await predictionSnapshot({ officeId: "bureau-002", periodStart: forecastFrom, predictedValue: 250, metric: PredictionMetric.REVENUE });

    const signal = await computePredictedChangeSignal(null, PredictionMetric.REVENUE);

    expect(signal.baselineValue).toBe(300);
    expect(signal.predictedValue).toBe(400);
  });
});

describe("computePredictedChangeRanking", () => {
  const today = new Date();
  const forecastFrom = formatDateOnly(today);
  const baselineFrom = formatDateOnly(subtractDays(today, env.PREDICTION_DAILY_WINDOW_DAYS));

  function predictionSnapshot(officeId: string, predictedValue: number) {
    return prisma.predictionSnapshot.create({
      data: {
        officeId,
        periodStart: new Date(forecastFrom),
        metric: PredictionMetric.REVENUE,
        granularity: PredictionGranularity.DAILY,
        predictedValue,
      },
    });
  }

  it("ranks every office by changePercent, descending, joined with its name/region", async () => {
    await snapshot({ officeId: "bureau-001", periodStart: baselineFrom, revenue: 100 });
    await snapshot({ officeId: "bureau-002", periodStart: baselineFrom, revenue: 100 });
    await snapshot({ officeId: "bureau-003", periodStart: baselineFrom, revenue: 100 });
    await predictionSnapshot("bureau-001", 150); // +50%
    await predictionSnapshot("bureau-002", 80); // -20%
    await predictionSnapshot("bureau-003", 200); // +100%

    const ranking = await computePredictedChangeRanking(PredictionMetric.REVENUE);

    expect(ranking.map((row) => row.officeId)).toEqual(["bureau-003", "bureau-001", "bureau-002"]);
    const topRow = ranking[0];
    expect(topRow.changePercent).toBeCloseTo(100);
    const office = await prisma.office.findUniqueOrThrow({ where: { id: "bureau-003" } });
    expect(topRow.officeName).toBe(office.name);
    expect(topRow.region).toBe(office.region);
  });

  it("sorts an office with no baseline data last (null treated as the worst case, not excluded)", async () => {
    await snapshot({ officeId: "bureau-001", periodStart: baselineFrom, revenue: 100 });
    await predictionSnapshot("bureau-001", 150);
    await predictionSnapshot("bureau-002", 999); // no matching KpiSnapshot row at all

    const ranking = await computePredictedChangeRanking(PredictionMetric.REVENUE);

    expect(ranking.map((row) => row.officeId)).toEqual(["bureau-001", "bureau-002"]);
    expect(ranking[1].baselineValue).toBeNull();
    expect(ranking[1].changePercent).toBeNull();
  });

  it("omits an office with no prediction data at all for this metric", async () => {
    await snapshot({ officeId: "bureau-001", periodStart: baselineFrom, revenue: 100 });
    await predictionSnapshot("bureau-001", 150);
    // bureau-002 has KPI history but never got a REVENUE prediction row.
    await snapshot({ officeId: "bureau-002", periodStart: baselineFrom, revenue: 500 });

    const ranking = await computePredictedChangeRanking(PredictionMetric.REVENUE);

    expect(ranking.map((row) => row.officeId)).toEqual(["bureau-001"]);
  });
});
