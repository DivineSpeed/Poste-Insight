import { PredictionGranularity, PredictionMetric } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as llmClient from "../../clients/llm/client";
import { env } from "../../config/env";
import { addDays, formatDateOnly, subtractDays } from "../../lib/date";
import { prisma } from "../../lib/prisma";
import { resetDatabase } from "../../test/resetDatabase";
import { syncOfficesFromBiApi } from "../office/office.service";
import { computeInsightInputs, computeStalenessKey, generateInsight } from "./insightGeneration.service";

// Same reasoning as anomalyAnalysis.service.test.ts: no always-on LLM
// backend exists in this stack (ollama is opt-in), so the client is mocked
// here too — these tests are about generateInsight's own logic (input
// computation, prompt/staleness content, schema validation, DB upsert), not
// about actually reaching a model.
vi.mock("../../clients/llm/client", async () => {
  const actual = await vi.importActual<typeof llmClient>("../../clients/llm/client");
  return { ...actual, generateChatCompletion: vi.fn() };
});

beforeEach(async () => {
  await resetDatabase();
  await syncOfficesFromBiApi();
  vi.mocked(llmClient.generateChatCompletion).mockReset();
});

// Dates computed relative to "now" (CLAUDE.md §5), same pattern
// metrics.service.test.ts's own computePredictedChangeSignal tests use —
// the signal these tests build on is itself relative to today.
const today = new Date();
const forecastFrom = formatDateOnly(today);
const forecastTo = formatDateOnly(addDays(today, env.PREDICTION_DAILY_WINDOW_DAYS - 1));
const baselineFrom = formatDateOnly(subtractDays(today, env.PREDICTION_DAILY_WINDOW_DAYS));
const baselineTo = formatDateOnly(subtractDays(today, 1));
const nextMonthStart = formatDateOnly(addDays(today, 40));

function kpiSnapshot(officeId: string, periodStart: string, clientsCount: number) {
  return prisma.kpiSnapshot.create({
    data: {
      officeId,
      periodStart: new Date(periodStart),
      clientsCount,
      opsCount: 0,
      revenue: 0,
      parcelVolume: 0,
      delayedParcelCount: 0,
      activeAgentsCount: 1,
    },
  });
}

interface PredictionOverrides {
  officeId: string;
  periodStart: string;
  predictedValue: number;
  metric?: PredictionMetric;
  granularity?: PredictionGranularity;
  confidenceLow?: number | null;
  confidenceHigh?: number | null;
}

function predictionSnapshot(overrides: PredictionOverrides) {
  return prisma.predictionSnapshot.create({
    data: {
      officeId: overrides.officeId,
      periodStart: new Date(overrides.periodStart),
      metric: overrides.metric ?? PredictionMetric.CLIENTS_COUNT,
      granularity: overrides.granularity ?? PredictionGranularity.DAILY,
      predictedValue: overrides.predictedValue,
      confidenceLow: overrides.confidenceLow ?? null,
      confidenceHigh: overrides.confidenceHigh ?? null,
    },
  });
}

describe("computeInsightInputs", () => {
  it("combines the predicted-change signal with the highest-predictedValue MONTHLY row", async () => {
    await kpiSnapshot("bureau-001", baselineFrom, 100);
    await predictionSnapshot({ officeId: "bureau-001", periodStart: forecastFrom, predictedValue: 150 });
    await predictionSnapshot({
      officeId: "bureau-001",
      periodStart: nextMonthStart,
      granularity: PredictionGranularity.MONTHLY,
      predictedValue: 5000,
      confidenceLow: 4500,
      confidenceHigh: 5500,
    });
    // A lower-predictedValue MONTHLY row — must lose to the one above.
    await predictionSnapshot({
      officeId: "bureau-001",
      periodStart: baselineFrom,
      granularity: PredictionGranularity.MONTHLY,
      predictedValue: 100,
    });

    const inputs = await computeInsightInputs("bureau-001", PredictionMetric.CLIENTS_COUNT);

    expect(inputs.signal.predictedValue).toBe(150);
    expect(inputs.peakMonth).toEqual({
      periodStart: new Date(nextMonthStart),
      predictedValue: 5000,
      confidenceLow: 4500,
      confidenceHigh: 5500,
    });
  });

  it("returns a null peakMonth when no MONTHLY row exists for that office/metric", async () => {
    await predictionSnapshot({ officeId: "bureau-001", periodStart: forecastFrom, predictedValue: 150 });

    const inputs = await computeInsightInputs("bureau-001", PredictionMetric.CLIENTS_COUNT);

    expect(inputs.peakMonth).toBeNull();
  });
});

describe("computeStalenessKey", () => {
  it("is identical for identical inputs and differs when any field changes", () => {
    const base = { signal: { predictedValue: 150, baselineValue: 100, changePercent: 50 }, peakMonth: null };
    const changedPredicted = { ...base, signal: { ...base.signal, predictedValue: 151 } };
    const changedPeakMonth = {
      ...base,
      peakMonth: { periodStart: new Date(nextMonthStart), predictedValue: 5000, confidenceLow: null, confidenceHigh: null },
    };

    expect(computeStalenessKey(base)).toBe(computeStalenessKey({ ...base }));
    expect(computeStalenessKey(base)).not.toBe(computeStalenessKey(changedPredicted));
    expect(computeStalenessKey(base)).not.toBe(computeStalenessKey(changedPeakMonth));
  });
});

const SAMPLE_CONTENT = {
  headline: "Hausse d'activité attendue",
  explanation: "La prévision dépasse la référence historique récente.",
  recommendation: "Prévoyez plus de personnel la semaine prochaine.",
};

describe("generateInsight", () => {
  it("upserts a new AIInsight row from a grounded, valid model response", async () => {
    await kpiSnapshot("bureau-001", baselineFrom, 100);
    await predictionSnapshot({ officeId: "bureau-001", periodStart: forecastFrom, predictedValue: 150 });
    vi.mocked(llmClient.generateChatCompletion).mockResolvedValue(JSON.stringify(SAMPLE_CONTENT));

    await generateInsight("bureau-001", PredictionMetric.CLIENTS_COUNT);

    const row = await prisma.aIInsight.findUniqueOrThrow({
      where: { officeId_metric: { officeId: "bureau-001", metric: PredictionMetric.CLIENTS_COUNT } },
    });
    expect(row.content).toEqual(SAMPLE_CONTENT);
    expect(row.stalenessKey).toBe(computeStalenessKey(await computeInsightInputs("bureau-001", PredictionMetric.CLIENTS_COUNT)));
  });

  it("overwrites an existing row on regeneration rather than creating a duplicate", async () => {
    await predictionSnapshot({ officeId: "bureau-001", periodStart: forecastFrom, predictedValue: 150 });
    vi.mocked(llmClient.generateChatCompletion).mockResolvedValue(JSON.stringify({ ...SAMPLE_CONTENT, headline: "Première version" }));
    await generateInsight("bureau-001", PredictionMetric.CLIENTS_COUNT);

    vi.mocked(llmClient.generateChatCompletion).mockResolvedValue(JSON.stringify({ ...SAMPLE_CONTENT, headline: "Version mise à jour" }));
    await generateInsight("bureau-001", PredictionMetric.CLIENTS_COUNT);

    const rows = await prisma.aIInsight.findMany({ where: { officeId: "bureau-001", metric: PredictionMetric.CLIENTS_COUNT } });
    expect(rows).toHaveLength(1);
    expect((rows[0].content as typeof SAMPLE_CONTENT).headline).toBe("Version mise à jour");
  });

  it("does nothing and never calls the LLM when there's no forecast data yet", async () => {
    await generateInsight("bureau-001", PredictionMetric.CLIENTS_COUNT);

    expect(llmClient.generateChatCompletion).not.toHaveBeenCalled();
    const row = await prisma.aIInsight.findUnique({
      where: { officeId_metric: { officeId: "bureau-001", metric: PredictionMetric.CLIENTS_COUNT } },
    });
    expect(row).toBeNull();
  });

  it("throws (does not swallow) when the LLM call fails — unlike analyzeAnomaly, this caller needs to know", async () => {
    await predictionSnapshot({ officeId: "bureau-001", periodStart: forecastFrom, predictedValue: 150 });
    vi.mocked(llmClient.generateChatCompletion).mockRejectedValue(new Error("network error"));

    await expect(generateInsight("bureau-001", PredictionMetric.CLIENTS_COUNT)).rejects.toThrow("network error");
    const row = await prisma.aIInsight.findUnique({
      where: { officeId_metric: { officeId: "bureau-001", metric: PredictionMetric.CLIENTS_COUNT } },
    });
    expect(row).toBeNull();
  });

  it("throws when the model's response doesn't match the {headline, explanation, recommendation} contract", async () => {
    await predictionSnapshot({ officeId: "bureau-001", periodStart: forecastFrom, predictedValue: 150 });
    vi.mocked(llmClient.generateChatCompletion).mockResolvedValue(JSON.stringify({ not: "the expected shape" }));

    await expect(generateInsight("bureau-001", PredictionMetric.CLIENTS_COUNT)).rejects.toThrow();
  });

  it("only mentions numbers actually computed — never leaks the raw forecast window constant as a false precision claim", async () => {
    await kpiSnapshot("bureau-001", baselineFrom, 100);
    await kpiSnapshot("bureau-001", baselineTo, 20);
    await predictionSnapshot({ officeId: "bureau-001", periodStart: forecastFrom, predictedValue: 150 });
    await predictionSnapshot({ officeId: "bureau-001", periodStart: forecastTo, predictedValue: 50 });
    vi.mocked(llmClient.generateChatCompletion).mockResolvedValue(JSON.stringify(SAMPLE_CONTENT));

    await generateInsight("bureau-001", PredictionMetric.CLIENTS_COUNT);

    const [{ messages }] = vi.mocked(llmClient.generateChatCompletion).mock.calls[0];
    const promptText = messages.map((message) => message.content).join("\n");
    expect(promptText).toContain("200 clients");
    // computeDelta(200, 120) = (200-120)/120*100 = 66.6666...%
    expect(promptText).toContain("66.7%");
  });
});
