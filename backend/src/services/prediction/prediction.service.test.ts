import { PredictionGranularity, PredictionMetric } from "@prisma/client";
import { beforeEach, describe, expect, it } from "vitest";
import { env } from "../../config/env";
import { prisma } from "../../lib/prisma";
import { resetDatabase } from "../../test/resetDatabase";
import { syncOfficesFromBiApi } from "../office/office.service";
import { refreshPredictions, upsertPredictionSnapshots } from "./prediction.service";

// PredictionSnapshot.officeId is a real FK to Office — offices must exist
// first, same dependency the poll job itself respects (see index.ts wiring).
beforeEach(async () => {
  await resetDatabase();
  await syncOfficesFromBiApi();
});

// A date guaranteed to already be in the past for the foreseeable future —
// used to seed a "definitely expired" fixture row, not a moving "N days
// ago" computation: unlike a future-dated fixture, a fixed past date can't
// itself go stale, it only gets more true over time.
const LONG_PAST_DATE = new Date("2020-01-01");

describe("upsertPredictionSnapshots", () => {
  it("creates a row, then updates the same row on re-upsert instead of duplicating it", async () => {
    const row = {
      periodStart: "2026-01-05",
      officeId: "bureau-001",
      metric: "revenue" as const,
      predictedValue: 5000,
      confidenceLow: 4500,
      confidenceHigh: 5500,
    };

    await upsertPredictionSnapshots([row], PredictionGranularity.MONTHLY);
    await upsertPredictionSnapshots([{ ...row, predictedValue: 6000 }], PredictionGranularity.MONTHLY);

    const rows = await prisma.predictionSnapshot.findMany({ where: { officeId: "bureau-001" } });
    expect(rows).toHaveLength(1);
    expect(rows[0].predictedValue.toNumber()).toBe(6000);
    expect(rows[0].metric).toBe(PredictionMetric.REVENUE);
    expect(rows[0].granularity).toBe(PredictionGranularity.MONTHLY);
  });

  it("stores null confidence bounds as null, not zero", async () => {
    await upsertPredictionSnapshots(
      [
        {
          periodStart: "2026-01-05",
          officeId: "bureau-001",
          metric: "clients_count",
          predictedValue: 200,
          confidenceLow: null,
          confidenceHigh: null,
        },
      ],
      PredictionGranularity.DAILY,
    );

    const snapshot = await prisma.predictionSnapshot.findFirstOrThrow({ where: { officeId: "bureau-001" } });
    expect(snapshot.confidenceLow).toBeNull();
    expect(snapshot.confidenceHigh).toBeNull();
  });

  it("treats the same office/period across different metrics as separate rows, not a conflict", async () => {
    await upsertPredictionSnapshots(
      [
        {
          periodStart: "2026-01-05",
          officeId: "bureau-001",
          metric: "revenue",
          predictedValue: 5000,
          confidenceLow: null,
          confidenceHigh: null,
        },
        {
          periodStart: "2026-01-05",
          officeId: "bureau-001",
          metric: "clients_count",
          predictedValue: 200,
          confidenceLow: null,
          confidenceHigh: null,
        },
      ],
      PredictionGranularity.MONTHLY,
    );

    const rows = await prisma.predictionSnapshot.findMany({ where: { officeId: "bureau-001" } });
    expect(rows).toHaveLength(2);
  });

  it("treats the same office/period/metric at different granularities as separate rows, not a conflict", async () => {
    const row = {
      periodStart: "2026-01-01",
      officeId: "bureau-001",
      metric: "revenue" as const,
      predictedValue: 5000,
      confidenceLow: null,
      confidenceHigh: null,
    };

    await upsertPredictionSnapshots([row], PredictionGranularity.DAILY);
    await upsertPredictionSnapshots([row], PredictionGranularity.MONTHLY);

    const rows = await prisma.predictionSnapshot.findMany({ where: { officeId: "bureau-001" } });
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => r.granularity).sort()).toEqual([PredictionGranularity.DAILY, PredictionGranularity.MONTHLY].sort());
  });
});

describe("refreshPredictions", () => {
  it(
    "populates daily (near-term) and monthly (whole-horizon) rows that deliberately overlap near-term, never derived from each other",
    async () => {
      await refreshPredictions();

      const dailyRows = await prisma.predictionSnapshot.findMany({ where: { granularity: PredictionGranularity.DAILY } });
      const monthlyRows = await prisma.predictionSnapshot.findMany({ where: { granularity: PredictionGranularity.MONTHLY } });

      expect(dailyRows.length).toBeGreaterThan(0);
      expect(monthlyRows.length).toBeGreaterThan(0);

      const today = new Date();
      today.setUTCHours(0, 0, 0, 0);
      const dailyWindowEnd = new Date(today);
      dailyWindowEnd.setUTCDate(dailyWindowEnd.getUTCDate() + env.PREDICTION_DAILY_WINDOW_DAYS);
      const currentMonthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));

      for (const row of dailyRows) {
        expect(row.periodStart.getTime()).toBeGreaterThanOrEqual(today.getTime());
        expect(row.periodStart.getTime()).toBeLessThan(dailyWindowEnd.getTime());
      }
      // Monthly rows start from the current month, not from where the daily
      // window ends — the near-term month(s) deliberately overlap the daily
      // rows above (module H's predicted-change signal reads this monthly
      // row directly instead of summing daily rows).
      for (const row of monthlyRows) {
        expect(row.periodStart.getTime()).toBeGreaterThanOrEqual(currentMonthStart.getTime());
      }
      expect(monthlyRows.some((row) => row.periodStart.getTime() === currentMonthStart.getTime())).toBe(true);
    },
    30000,
  );

  it(
    "removes rows whose period has fully passed, grain-aware — a long-expired daily and monthly row are both pruned",
    async () => {
      await prisma.predictionSnapshot.createMany({
        data: [
          {
            officeId: "bureau-001",
            periodStart: LONG_PAST_DATE,
            metric: PredictionMetric.REVENUE,
            granularity: PredictionGranularity.DAILY,
            predictedValue: 1,
          },
          {
            officeId: "bureau-001",
            periodStart: LONG_PAST_DATE,
            metric: PredictionMetric.REVENUE,
            granularity: PredictionGranularity.MONTHLY,
            predictedValue: 1,
          },
        ],
      });

      await refreshPredictions();

      const stale = await prisma.predictionSnapshot.findMany({ where: { periodStart: LONG_PAST_DATE } });
      expect(stale).toHaveLength(0);
    },
    30000,
  );
});
