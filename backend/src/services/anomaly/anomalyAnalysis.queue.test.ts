import { beforeEach, describe, expect, it, vi } from "vitest";
import { subtractMinutes } from "../../lib/date";
import { prisma } from "../../lib/prisma";
import { resetDatabase } from "../../test/resetDatabase";
import { syncOfficesFromBiApi } from "../office/office.service";
import { upsertAnomalies } from "./anomaly.service";
import * as anomalyAnalysisService from "./anomalyAnalysis.service";
import { enqueuePendingAnalysis, enqueueStalePendingAnalysis } from "./anomalyAnalysis.queue";

vi.mock("./anomalyAnalysis.service", () => ({ analyzeAnomaly: vi.fn() }));

beforeEach(async () => {
  await resetDatabase();
  await syncOfficesFromBiApi();
  vi.mocked(anomalyAnalysisService.analyzeAnomaly).mockReset().mockResolvedValue(undefined);
});

describe("enqueuePendingAnalysis", () => {
  it("enqueues every anomaly still at analysisStatus=PENDING", async () => {
    await upsertAnomalies([
      { id: "anm-1", occurredAt: "2026-01-05", officeId: "bureau-001", anomalyScore: 0.7, details: {} },
      { id: "anm-2", occurredAt: "2026-01-06", officeId: "bureau-001", anomalyScore: 0.8, details: {} },
    ]);

    await enqueuePendingAnalysis();

    expect(anomalyAnalysisService.analyzeAnomaly).toHaveBeenCalledTimes(2);
  });

  it("does not re-enqueue an anomaly still in flight from a previous call", async () => {
    await upsertAnomalies([{ id: "anm-1", occurredAt: "2026-01-05", officeId: "bureau-001", anomalyScore: 0.7, details: {} }]);

    let resolveAnalysis!: () => void;
    const inFlightPromise = new Promise<void>((resolve) => {
      resolveAnalysis = resolve;
    });
    vi.mocked(anomalyAnalysisService.analyzeAnomaly).mockReturnValueOnce(inFlightPromise);

    await enqueuePendingAnalysis();
    await enqueuePendingAnalysis();

    expect(anomalyAnalysisService.analyzeAnomaly).toHaveBeenCalledTimes(1);

    resolveAnalysis();
    await inFlightPromise;
  });

  it("allows re-enqueuing the same anomaly once the previous analysis has settled", async () => {
    await upsertAnomalies([{ id: "anm-1", occurredAt: "2026-01-05", officeId: "bureau-001", anomalyScore: 0.7, details: {} }]);

    await enqueuePendingAnalysis();
    // The row is still PENDING in the DB (the mock never actually updates
    // it), so a later call — e.g. the stale-pending sweep — should be able
    // to re-enqueue it once the first attempt has finished.
    await vi.waitFor(() => expect(anomalyAnalysisService.analyzeAnomaly).toHaveBeenCalledTimes(1));
    await enqueuePendingAnalysis();

    expect(anomalyAnalysisService.analyzeAnomaly).toHaveBeenCalledTimes(2);
  });
});

describe("enqueueStalePendingAnalysis", () => {
  it("skips a PENDING anomaly created more recently than the stale threshold", async () => {
    await upsertAnomalies([{ id: "anm-fresh", occurredAt: "2026-01-05", officeId: "bureau-001", anomalyScore: 0.7, details: {} }]);

    await enqueueStalePendingAnalysis();

    expect(anomalyAnalysisService.analyzeAnomaly).not.toHaveBeenCalled();
  });

  it("enqueues a PENDING anomaly older than the stale threshold", async () => {
    await upsertAnomalies([{ id: "anm-stale", occurredAt: "2026-01-05", officeId: "bureau-001", anomalyScore: 0.7, details: {} }]);
    await prisma.anomaly.update({
      where: { id: "anm-stale" },
      data: { createdAt: subtractMinutes(new Date(), 60) },
    });

    await enqueueStalePendingAnalysis();

    expect(anomalyAnalysisService.analyzeAnomaly).toHaveBeenCalledTimes(1);
    expect(anomalyAnalysisService.analyzeAnomaly).toHaveBeenCalledWith(expect.objectContaining({ id: "anm-stale" }));
  });

  it("never enqueues an anomaly that's already COMPLETED, stale or not", async () => {
    await upsertAnomalies([{ id: "anm-done", occurredAt: "2026-01-05", officeId: "bureau-001", anomalyScore: 0.7, details: {} }]);
    await prisma.anomaly.update({
      where: { id: "anm-done" },
      data: { analysisStatus: "COMPLETED", createdAt: subtractMinutes(new Date(), 60) },
    });

    await enqueueStalePendingAnalysis();

    expect(anomalyAnalysisService.analyzeAnomaly).not.toHaveBeenCalled();
  });
});
