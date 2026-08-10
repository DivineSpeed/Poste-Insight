import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../lib/prisma";
import { resetDatabase } from "../../test/resetDatabase";
import { syncOfficesFromBiApi } from "../office/office.service";
import { backfillAnomalyHistory, getAnomalyById, listAnomalies, upsertAnomalies } from "./anomaly.service";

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

describe("listAnomalies", () => {
  beforeEach(async () => {
    await upsertAnomalies([
      { id: "anm-1", occurredAt: "2026-01-01", officeId: "bureau-001", anomalyScore: 0.7, details: {} },
      { id: "anm-2", occurredAt: "2026-01-03", officeId: "bureau-001", anomalyScore: 0.7, details: {} },
      { id: "anm-3", occurredAt: "2026-01-02", officeId: "bureau-002", anomalyScore: 0.7, details: {} },
      { id: "anm-4-pending", occurredAt: "2026-01-04", officeId: "bureau-001", anomalyScore: 0.7, details: {} },
    ]);
    // upsertAnomalies never touches analysisStatus (see its own comment) —
    // every row above starts PENDING. Mark everything but anm-4-pending
    // COMPLETED, matching how the real analysis pipeline would fill them in.
    await prisma.anomaly.updateMany({
      where: { id: { in: ["anm-1", "anm-2", "anm-3"] } },
      data: { analysisStatus: "COMPLETED" },
    });
  });

  it("returns every COMPLETED anomaly most-recent-first by default", async () => {
    const result = await listAnomalies({});
    expect(result.anomalies.map((a) => a.id)).toEqual(["anm-2", "anm-3", "anm-1"]);
    expect(result.total).toBe(3);
  });

  it("never returns a still-PENDING anomaly — module I: invisible until analysis completes", async () => {
    const result = await listAnomalies({});
    expect(result.anomalies.map((a) => a.id)).not.toContain("anm-4-pending");
  });

  it("filters by officeId", async () => {
    const result = await listAnomalies({ officeId: "bureau-002" });
    expect(result.anomalies.map((a) => a.id)).toEqual(["anm-3"]);
    expect(result.total).toBe(1);
  });

  it("filters by severity, accepting more than one value", async () => {
    await prisma.anomaly.update({ where: { id: "anm-1" }, data: { severity: "HIGH" } });
    await prisma.anomaly.update({ where: { id: "anm-2" }, data: { severity: "LOW" } });
    await prisma.anomaly.update({ where: { id: "anm-3" }, data: { severity: "MEDIUM" } });

    const highOnly = await listAnomalies({ severity: ["HIGH"] });
    expect(highOnly.anomalies.map((a) => a.id)).toEqual(["anm-1"]);

    const highOrMedium = await listAnomalies({ severity: ["HIGH", "MEDIUM"] });
    expect(highOrMedium.anomalies.map((a) => a.id)).toEqual(["anm-3", "anm-1"]);
  });

  it("filters by a from/to date range, inclusive of the whole day on both ends", async () => {
    // anm-1 occurredAt 01-01, anm-3 01-02, anm-2 01-03.
    const exactDay = await listAnomalies({ from: "2026-01-02", to: "2026-01-02" });
    expect(exactDay.anomalies.map((a) => a.id)).toEqual(["anm-3"]);

    const range = await listAnomalies({ from: "2026-01-01", to: "2026-01-02" });
    expect(range.anomalies.map((a) => a.id)).toEqual(["anm-3", "anm-1"]);
  });

  it("paginates using the shared resolvePagination helper", async () => {
    const result = await listAnomalies({ page: 2, pageSize: 2 });
    expect(result.anomalies.map((a) => a.id)).toEqual(["anm-1"]);
    expect(result.page).toBe(2);
    expect(result.pageSize).toBe(2);
    expect(result.total).toBe(3);
  });
});

describe("getAnomalyById", () => {
  it("returns the anomaly once it's COMPLETED", async () => {
    await upsertAnomalies([{ id: "anm-1", occurredAt: "2026-01-01", officeId: "bureau-001", anomalyScore: 0.7, details: {} }]);
    await prisma.anomaly.update({ where: { id: "anm-1" }, data: { analysisStatus: "COMPLETED" } });

    const anomaly = await getAnomalyById("anm-1");
    expect(anomaly?.id).toBe("anm-1");
  });

  it("returns null for a still-PENDING anomaly, same as if it didn't exist", async () => {
    await upsertAnomalies([{ id: "anm-1", occurredAt: "2026-01-01", officeId: "bureau-001", anomalyScore: 0.7, details: {} }]);

    const anomaly = await getAnomalyById("anm-1");
    expect(anomaly).toBeNull();
  });

  it("returns null when it doesn't exist", async () => {
    const anomaly = await getAnomalyById("does-not-exist");
    expect(anomaly).toBeNull();
  });
});
