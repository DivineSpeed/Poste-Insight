import { PredictionGranularity, PredictionMetric } from "@prisma/client";
import { z } from "zod";
import { type ChatMessage, generateChatCompletion } from "../../clients/llm/client";
import { prisma } from "../../lib/prisma";
import * as metricsService from "../metrics/metrics.service";
import type { PredictedChangeSignal } from "../metrics/metrics.service";
import { buildInsightUserPrompt, INSIGHT_SYSTEM_PROMPT } from "./insightGeneration.prompts";
import type { InsightPeakMonth } from "./insightGeneration.prompts";

// The model's own JSON output contract — our prompt (insightGeneration.
// prompts.ts), not the BI/ML API's wire shape, so this validates at the
// call site rather than living in clients/llm/client.schemas.ts (same split
// anomalyAnalysis.service.ts's analysisResultSchema already documents).
// Three structured fields, not one paragraph — stored verbatim as
// AIInsight.content (Json), rendered by the frontend as a headline + two
// icon-led rows instead of a prose block.
const insightResultSchema = z.object({
  headline: z.string(),
  explanation: z.string(),
  recommendation: z.string(),
});

export type InsightContent = z.infer<typeof insightResultSchema>;

export interface InsightInputs {
  signal: PredictedChangeSignal;
  peakMonth: InsightPeakMonth | null;
}

// A single un-aggregated MONTHLY row (highest predictedValue for this
// office/metric) — deliberately not derived from the rolling-window signal
// below, which is a SUM of DAILY rows and so has no valid confidence band
// of its own (conventions.md's Database section: a forecast's confidence
// interval is never re-aggregated on our side, only forwarded exactly as
// the BI/ML API stored it). This is the one place in the insight's inputs
// that can honestly carry a confidence range.
async function findPeakMonth(officeId: string, metric: PredictionMetric): Promise<InsightPeakMonth | null> {
  const row = await prisma.predictionSnapshot.findFirst({
    where: { officeId, metric, granularity: PredictionGranularity.MONTHLY },
    orderBy: { predictedValue: "desc" },
  });
  if (!row) {
    return null;
  }
  return {
    periodStart: row.periodStart,
    predictedValue: row.predictedValue.toNumber(),
    confidenceLow: row.confidenceLow?.toNumber() ?? null,
    confidenceHigh: row.confidenceHigh?.toNumber() ?? null,
  };
}

export async function computeInsightInputs(officeId: string, metric: PredictionMetric): Promise<InsightInputs> {
  const [signal, peakMonth] = await Promise.all([metricsService.computePredictedChangeSignal(officeId, metric), findPeakMonth(officeId, metric)]);
  return { signal, peakMonth };
}

// A canonical JSON string of exactly the inputs fed to the prompt — not
// hashed, since this is only ever string-compared against its own
// previously stored value, never used as a lookup key. Regenerating only
// when this actually changes is what avoids burning an LLM call every
// refresh cycle for data that hasn't moved (modules.md module I: "only call
// the LLM when a relevant change is actually detected"). Must be computed
// identically regardless of caller (generateInsight vs. the eager scan in
// insightGeneration.queue.ts) — both go through this one function, never a
// second hand-rolled JSON.stringify.
export function computeStalenessKey(inputs: InsightInputs): string {
  return JSON.stringify({
    predictedValue: inputs.signal.predictedValue,
    baselineValue: inputs.signal.baselineValue,
    changePercent: inputs.signal.changePercent,
    peakMonth: inputs.peakMonth
      ? {
          periodStart: inputs.peakMonth.periodStart.toISOString(),
          predictedValue: inputs.peakMonth.predictedValue,
          confidenceLow: inputs.peakMonth.confidenceLow,
          confidenceHigh: inputs.peakMonth.confidenceHigh,
        }
      : null,
  });
}

// The actual LLM call + upsert for one office/metric. Deliberately THROWS
// on failure (network, a non-JSON/schema-invalid model response) rather
// than swallowing it the way analyzeAnomaly does — this function has two
// different callers (insightGeneration.queue.ts) with different needs: the
// eager scheduled scan wants log-and-continue (same resilience anomaly
// analysis has, and a failed attempt here naturally retries on the very
// next refresh cycle since the stalenessKey never advanced), while the
// manual "Regenerate insight" endpoint is an attended, interactive request
// where silently doing nothing on failure would look like a broken button,
// not a real error — same reasoning dataRefresh.service.ts's triggerRefresh
// already applies to its own manual trigger. Each caller decides how to
// handle the throw; this function just does the work.
export async function generateInsight(officeId: string, metric: PredictionMetric): Promise<void> {
  const inputs = await computeInsightInputs(officeId, metric);
  if (inputs.signal.predictedValue === null) {
    // No forecast data yet for this office/metric — nothing to interpret.
    // Forcing the model to comment on missing data would produce an
    // ungrounded, made-up-sounding insight (same "never force a conclusion"
    // principle anomalyAnalysis.prompts.ts already applies to
    // patternInsight). Not a failure — just nothing to do yet.
    return;
  }

  const stalenessKey = computeStalenessKey(inputs);
  const messages: ChatMessage[] = [
    { role: "system", content: INSIGHT_SYSTEM_PROMPT },
    { role: "user", content: buildInsightUserPrompt(metric, inputs.signal, inputs.peakMonth) },
  ];
  const responseText = await generateChatCompletion({ messages, jsonResponse: true });
  const result = insightResultSchema.parse(JSON.parse(responseText) as unknown);

  await prisma.aIInsight.upsert({
    where: { officeId_metric: { officeId, metric } },
    create: { officeId, metric, content: result, lastGeneratedAt: new Date(), stalenessKey },
    update: { content: result, lastGeneratedAt: new Date(), stalenessKey },
  });
}
