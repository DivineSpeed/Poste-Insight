import { PredictionGranularity, PredictionMetric } from "@prisma/client";
import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../lib/prisma";
import { resetDatabase } from "../../test/resetDatabase";
import { syncOfficesFromBiApi } from "../office/office.service";
import { getNetworkForecast, getOfficeForecast } from "./forecast.service";

// PredictionSnapshot.officeId is a real FK to Office — same dependency
// prediction.service.test.ts already respects.
beforeEach(async () => {
  await resetDatabase();
  await syncOfficesFromBiApi();
});

interface PredictionOverrides {
  officeId: string;
  periodStart: string;
  metric?: PredictionMetric;
  granularity?: PredictionGranularity;
  predictedValue: number;
  confidenceLow?: number | null;
  confidenceHigh?: number | null;
}

function predictionSnapshot(overrides: PredictionOverrides) {
  return prisma.predictionSnapshot.create({
    data: {
      officeId: overrides.officeId,
      periodStart: new Date(overrides.periodStart),
      metric: overrides.metric ?? PredictionMetric.REVENUE,
      granularity: overrides.granularity ?? PredictionGranularity.DAILY,
      predictedValue: overrides.predictedValue,
      confidenceLow: overrides.confidenceLow ?? null,
      confidenceHigh: overrides.confidenceHigh ?? null,
    },
  });
}

describe("getOfficeForecast", () => {
  it("splits rows by metric and granularity, only for the requested office", async () => {
    await predictionSnapshot({ officeId: "bureau-001", periodStart: "2026-03-01", metric: PredictionMetric.REVENUE, granularity: PredictionGranularity.DAILY, predictedValue: 1000 });
    await predictionSnapshot({ officeId: "bureau-001", periodStart: "2026-04-01", metric: PredictionMetric.REVENUE, granularity: PredictionGranularity.MONTHLY, predictedValue: 30000 });
    await predictionSnapshot({ officeId: "bureau-001", periodStart: "2026-03-01", metric: PredictionMetric.CLIENTS_COUNT, granularity: PredictionGranularity.DAILY, predictedValue: 50 });
    await predictionSnapshot({ officeId: "bureau-002", periodStart: "2026-03-01", metric: PredictionMetric.REVENUE, granularity: PredictionGranularity.DAILY, predictedValue: 999 });

    const forecast = await getOfficeForecast("bureau-001");

    expect(forecast.revenue.daily).toEqual([{ periodStart: new Date("2026-03-01"), predictedValue: 1000, confidenceLow: null, confidenceHigh: null }]);
    expect(forecast.revenue.monthly).toEqual([{ periodStart: new Date("2026-04-01"), predictedValue: 30000, confidenceLow: null, confidenceHigh: null }]);
    expect(forecast.clientsCount.daily).toHaveLength(1);
    expect(forecast.opsCount.daily).toEqual([]);
  });

  it("forwards real confidence bounds, converting Decimal to number", async () => {
    await predictionSnapshot({ officeId: "bureau-001", periodStart: "2026-03-01", predictedValue: 1000, confidenceLow: 900, confidenceHigh: 1100 });

    const forecast = await getOfficeForecast("bureau-001");

    expect(forecast.revenue.daily[0]).toEqual({ periodStart: new Date("2026-03-01"), predictedValue: 1000, confidenceLow: 900, confidenceHigh: 1100 });
  });
});

describe("getNetworkForecast", () => {
  it("sums predictedValue across every office, per metric/granularity/period, with no confidence fields", async () => {
    await predictionSnapshot({ officeId: "bureau-001", periodStart: "2026-03-01", metric: PredictionMetric.REVENUE, predictedValue: 1000 });
    await predictionSnapshot({ officeId: "bureau-002", periodStart: "2026-03-01", metric: PredictionMetric.REVENUE, predictedValue: 500 });
    // A different period must stay a separate bucket, not folded into the one above.
    await predictionSnapshot({ officeId: "bureau-001", periodStart: "2026-03-02", metric: PredictionMetric.REVENUE, predictedValue: 200 });

    const forecast = await getNetworkForecast();

    expect(forecast.revenue.daily).toContainEqual({ periodStart: new Date("2026-03-01"), predictedValue: 1500 });
    expect(forecast.revenue.daily).toContainEqual({ periodStart: new Date("2026-03-02"), predictedValue: 200 });
    expect(Object.keys(forecast.revenue.daily[0])).not.toContain("confidenceLow");
  });
});
