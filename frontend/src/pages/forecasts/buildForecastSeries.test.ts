import { describe, expect, it } from "vitest";
import type { ForecastPoint, NetworkForecastPoint } from "../../api/forecasts.api";
import { buildNetworkMetricSeries, buildOfficeMetricSeries, findPeakForecastMonth } from "./buildForecastSeries";

describe("buildOfficeMetricSeries", () => {
  it("bridges the historical and forecast lines at the last historical index, no gap", () => {
    const historical = [
      { periodStart: "2026-08-01", value: 100 },
      { periodStart: "2026-08-02", value: 110 },
    ];
    const forecastPoints: ForecastPoint[] = [{ periodStart: "2026-08-03", predictedValue: 120, confidenceLow: 110, confidenceHigh: 130 }];

    const series = buildOfficeMetricSeries(historical, forecastPoints);

    expect(series.categories).toEqual(["2026-08-01", "2026-08-02", "2026-08-03"]);
    expect(series.historicalValues).toEqual([100, 110, null]);
    // Index 1 (the last historical point) is shared by both series —
    // that's the bridge; index 2 is the real forecast value.
    expect(series.forecastValues).toEqual([null, 110, 120]);
    expect(series.confidenceLow).toEqual([null, null, 110]);
    expect(series.confidenceHigh).toEqual([null, null, 130]);
    expect(series.todayIndex).toBe(1);
    expect(series.hasForecastData).toBe(true);
    expect(series.hasConfidenceData).toBe(true);
  });

  it("sorts forecast points by periodStart regardless of input order", () => {
    const forecastPoints: ForecastPoint[] = [
      { periodStart: "2026-09-01", predictedValue: 2, confidenceLow: null, confidenceHigh: null },
      { periodStart: "2026-08-01", predictedValue: 1, confidenceLow: null, confidenceHigh: null },
    ];

    const series = buildOfficeMetricSeries([], forecastPoints);

    expect(series.categories).toEqual(["2026-08-01", "2026-09-01"]);
    expect(series.forecastValues).toEqual([1, 2]);
  });

  it("handles no historical data at all (no bridge, forecast stands alone)", () => {
    const forecastPoints: ForecastPoint[] = [{ periodStart: "2026-08-01", predictedValue: 10, confidenceLow: null, confidenceHigh: null }];

    const series = buildOfficeMetricSeries([], forecastPoints);

    expect(series.categories).toEqual(["2026-08-01"]);
    expect(series.historicalValues).toEqual([null]);
    expect(series.forecastValues).toEqual([10]);
    expect(series.todayIndex).toBeNull();
  });

  it("reports no confidence data when every forecast point lacks a band", () => {
    const forecastPoints: ForecastPoint[] = [{ periodStart: "2026-08-01", predictedValue: 10, confidenceLow: null, confidenceHigh: null }];

    const series = buildOfficeMetricSeries([], forecastPoints);

    expect(series.hasConfidenceData).toBe(false);
  });

  it("reports no forecast data when the forecast array is empty, even with historical data present", () => {
    const historical = [{ periodStart: "2026-08-01", value: 100 }];

    const series = buildOfficeMetricSeries(historical, []);

    expect(series.hasForecastData).toBe(false);
  });
});

describe("buildNetworkMetricSeries", () => {
  it("omits confidence fields entirely, not just as nulls", () => {
    const historical = [{ periodStart: "2026-08-01", value: 100 }];
    const forecastPoints: NetworkForecastPoint[] = [{ periodStart: "2026-08-02", predictedValue: 200 }];

    const series = buildNetworkMetricSeries(historical, forecastPoints);

    expect(series.forecastValues).toEqual([100, 200]);
    expect(series.confidenceLow).toBeUndefined();
    expect(series.confidenceHigh).toBeUndefined();
    expect(series.hasConfidenceData).toBe(false);
  });
});

describe("findPeakForecastMonth", () => {
  it("returns the point with the highest predictedValue, regardless of order", () => {
    const monthly = [
      { periodStart: "2026-09-01", predictedValue: 100 },
      { periodStart: "2026-11-01", predictedValue: 300 },
      { periodStart: "2026-10-01", predictedValue: 200 },
    ];

    expect(findPeakForecastMonth(monthly)).toEqual({ periodStart: "2026-11-01", predictedValue: 300 });
  });

  it("returns null for an empty array", () => {
    expect(findPeakForecastMonth([])).toBeNull();
  });
});
