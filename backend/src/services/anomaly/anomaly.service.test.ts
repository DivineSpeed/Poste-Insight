import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../lib/prisma";
import { resetDatabase } from "../../test/resetDatabase";
import { syncOfficesFromBiApi } from "../office/office.service";
import { backfillAnomalyHistory, upsertAnomalies } from "./anomaly.service";

// Anomaly.officeId is a real FK to Office — offices must exist first, same
// dependency the poll job itself respects (see index.ts wiring).
beforeEach(async () => {
  await resetDatabase();
  await syncOfficesFromBiApi();
});

describe("upsertAnomalies", () => {
  it("discards a row below the anomaly-score cutoff", async () => {
    await upsertAnomalies([
      { id: "anm-below", occurredAt: "2026-01-05", officeId: "bureau-001", anomalyScore: 0.2, details: {} },
    ]);

    const anomaly = await prisma.anomaly.findUnique({ where: { id: "anm-below" } });
    expect(anomaly).toBeNull();
  });

  it("creates a row that passes the cutoff, then updates the same row on re-upsert instead of duplicating it", async () => {
    await upsertAnomalies([
      { id: "anm-passing", occurredAt: "2026-01-05", officeId: "bureau-001", anomalyScore: 0.7, details: { a: 1 } },
    ]);
    await upsertAnomalies([
      { id: "anm-passing", occurredAt: "2026-01-06", officeId: "bureau-001", anomalyScore: 0.9, details: { a: 2 } },
    ]);

    const rows = await prisma.anomaly.findMany({ where: { id: "anm-passing" } });
    expect(rows).toHaveLength(1);
    expect(rows[0].anomalyScore.toNumber()).toBe(0.9);
    expect(rows[0].details).toEqual({ a: 2 });
  });

  it("never overwrites module I's async analysis fields on a re-poll", async () => {
    await upsertAnomalies([
      { id: "anm-analyzed", occurredAt: "2026-01-05", officeId: "bureau-001", anomalyScore: 0.7, details: {} },
    ]);
    await prisma.anomaly.update({
      where: { id: "anm-analyzed" },
      data: {
        description: "Unusual withdrawal pattern",
        severity: "HIGH",
        patternInsight: "Recurs every Monday",
        analysisStatus: "COMPLETED",
      },
    });

    // Simulates the same anomaly reappearing in a later poll cycle, with a
    // changed score/details (the only fields the BI/ML side could actually
    // change on a re-fetch).
    await upsertAnomalies([
      { id: "anm-analyzed", occurredAt: "2026-01-05", officeId: "bureau-001", anomalyScore: 0.85, details: { updated: true } },
    ]);

    const anomaly = await prisma.anomaly.findUniqueOrThrow({ where: { id: "anm-analyzed" } });
    expect(anomaly.anomalyScore.toNumber()).toBe(0.85);
    expect(anomaly.details).toEqual({ updated: true });
    expect(anomaly.description).toBe("Unusual withdrawal pattern");
    expect(anomaly.severity).toBe("HIGH");
    expect(anomaly.patternInsight).toBe("Recurs every Monday");
    expect(anomaly.analysisStatus).toBe("COMPLETED");
  });
});

describe("backfillAnomalyHistory", () => {
  it("populates anomalies from the full mock history, all at or above the cutoff", async () => {
    await backfillAnomalyHistory();

    const anomalies = await prisma.anomaly.findMany();
    expect(anomalies.length).toBeGreaterThan(0);
    for (const anomaly of anomalies) {
      expect(anomaly.anomalyScore.toNumber()).toBeGreaterThanOrEqual(0.5);
    }
  });
});
