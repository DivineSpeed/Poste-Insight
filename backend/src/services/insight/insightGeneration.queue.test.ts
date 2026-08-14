import { PredictionGranularity, PredictionMetric } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { addDays } from "../../lib/date";
import { prisma } from "../../lib/prisma";
import { resetDatabase } from "../../test/resetDatabase";
import { syncOfficesFromBiApi } from "../office/office.service";
import * as insightGenerationService from "./insightGeneration.service";
import { refreshInsightsForChangedOffices, regenerateInsightNow } from "./insightGeneration.queue";

// Same reasoning as anomalyAnalysis.queue.test.ts: mock the actual
// generation function so these tests are about the scan/enqueue/dedup
// logic itself, not the LLM. computeInsightInputs/computeStalenessKey stay
// real (spread from actual) — the staleness scan's own correctness depends
// on them running against real fixture data.
vi.mock("./insightGeneration.service", async () => {
  const actual = await vi.importActual<typeof insightGenerationService>("./insightGeneration.service");
  return { ...actual, generateInsight: vi.fn() };
});

beforeEach(async () => {
  await resetDatabase();
  await syncOfficesFromBiApi();
  vi.mocked(insightGenerationService.generateInsight).mockReset().mockResolvedValue(undefined);
});

function predictionSnapshot(
  officeId: string,
  predictedValue: number,
  metric: PredictionMetric = PredictionMetric.CLIENTS_COUNT,
  periodStart: Date = new Date(),
) {
  return prisma.predictionSnapshot.create({
    data: { officeId, periodStart, metric, granularity: PredictionGranularity.DAILY, predictedValue },
  });
}

describe("refreshInsightsForChangedOffices", () => {
  it("enqueues generateInsight for an office/metric pair with no existing AIInsight row", async () => {
    await predictionSnapshot("bureau-001", 150);

    await refreshInsightsForChangedOffices();

    expect(insightGenerationService.generateInsight).toHaveBeenCalledWith("bureau-001", PredictionMetric.CLIENTS_COUNT);
  });

  it("skips an office/metric pair whose stalenessKey already matches the current inputs", async () => {
    await predictionSnapshot("bureau-001", 150);
    const stalenessKey = insightGenerationService.computeStalenessKey(
      await insightGenerationService.computeInsightInputs("bureau-001", PredictionMetric.CLIENTS_COUNT),
    );
    await prisma.aIInsight.create({
      data: {
        officeId: "bureau-001",
        metric: PredictionMetric.CLIENTS_COUNT,
        content: { headline: "déjà à jour", explanation: "x", recommendation: "x" },
        lastGeneratedAt: new Date(),
        stalenessKey,
      },
    });

    await refreshInsightsForChangedOffices();

    expect(insightGenerationService.generateInsight).not.toHaveBeenCalledWith("bureau-001", PredictionMetric.CLIENTS_COUNT);
  });

  it("re-enqueues once the underlying data (and so the stalenessKey) has actually changed", async () => {
    await predictionSnapshot("bureau-001", 150);
    const staleKey = insightGenerationService.computeStalenessKey(
      await insightGenerationService.computeInsightInputs("bureau-001", PredictionMetric.CLIENTS_COUNT),
    );
    await prisma.aIInsight.create({
      data: {
        officeId: "bureau-001",
        metric: PredictionMetric.CLIENTS_COUNT,
        content: { headline: "ancien", explanation: "x", recommendation: "x" },
        lastGeneratedAt: new Date(),
        stalenessKey: staleKey,
      },
    });
    // The signal moves: a second DAILY row (a different period) changes the
    // summed predictedValue.
    await predictionSnapshot("bureau-001", 50, PredictionMetric.CLIENTS_COUNT, addDays(new Date(), 1));

    await refreshInsightsForChangedOffices();

    expect(insightGenerationService.generateInsight).toHaveBeenCalledWith("bureau-001", PredictionMetric.CLIENTS_COUNT);
  });

  it("never enqueues an office/metric pair with no forecast data at all", async () => {
    await refreshInsightsForChangedOffices();

    expect(insightGenerationService.generateInsight).not.toHaveBeenCalled();
  });

  it("does not enqueue a second call for a pair still in flight from a previous scan", async () => {
    await predictionSnapshot("bureau-001", 150);
    let resolveGeneration!: () => void;
    const inFlightPromise = new Promise<void>((resolve) => {
      resolveGeneration = resolve;
    });
    vi.mocked(insightGenerationService.generateInsight).mockReturnValueOnce(inFlightPromise);

    await refreshInsightsForChangedOffices();
    await refreshInsightsForChangedOffices();

    expect(insightGenerationService.generateInsight).toHaveBeenCalledTimes(1);
    resolveGeneration();
    await inFlightPromise;
  });
});

describe("regenerateInsightNow", () => {
  it("awaits the real generation outcome", async () => {
    await regenerateInsightNow("bureau-001", PredictionMetric.CLIENTS_COUNT);

    expect(insightGenerationService.generateInsight).toHaveBeenCalledWith("bureau-001", PredictionMetric.CLIENTS_COUNT);
  });

  it("propagates a failure — unlike the eager scan, a manual regenerate must not fail silently", async () => {
    vi.mocked(insightGenerationService.generateInsight).mockRejectedValueOnce(new Error("llm down"));

    await expect(regenerateInsightNow("bureau-001", PredictionMetric.CLIENTS_COUNT)).rejects.toThrow("llm down");
  });

  it("piggy-backs on a scan-triggered generation already in flight for the same pair instead of double-queuing", async () => {
    await predictionSnapshot("bureau-001", 150);
    let resolveGeneration!: () => void;
    const inFlightPromise = new Promise<void>((resolve) => {
      resolveGeneration = resolve;
    });
    vi.mocked(insightGenerationService.generateInsight).mockReturnValueOnce(inFlightPromise);

    await refreshInsightsForChangedOffices();
    // The scan's own queued task has had a real, DB-heavy loop's worth of
    // time to actually start (bureau-001 is the only office with
    // prediction data, so it's the only one enqueued) — wait for it
    // explicitly rather than assume, since a fire-and-forget queue.add()
    // task only ever starts on a later microtask.
    await vi.waitFor(() => expect(insightGenerationService.generateInsight).toHaveBeenCalledTimes(1));

    const manualPromise = regenerateInsightNow("bureau-001", PredictionMetric.CLIENTS_COUNT);
    // Let regenerateInsightNow's own synchronous enqueue()/inFlight-dedup
    // check run before asserting no second call happened.
    await Promise.resolve();
    expect(insightGenerationService.generateInsight).toHaveBeenCalledTimes(1);

    resolveGeneration();
    await manualPromise;
  });
});
