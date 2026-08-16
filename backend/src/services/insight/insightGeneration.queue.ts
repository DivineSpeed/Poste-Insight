import { PredictionMetric } from "@prisma/client";
import { llmQueue } from "../../lib/llmQueue";
import { logger } from "../../lib/logger";
import { prisma } from "../../lib/prisma";
import { listOffices } from "../office/office.service";
import { computeInsightInputs, computeStalenessKey, generateInsight } from "./insightGeneration.service";

const ALL_METRICS = [PredictionMetric.CLIENTS_COUNT, PredictionMetric.REVENUE, PredictionMetric.OPS_COUNT];

function insightKey(officeId: string, metric: PredictionMetric): string {
  return `${officeId}:${metric}`;
}

// Guards against enqueuing a second LLM call for an office/metric pair still being generated —
// the eager scan and a manual regenerate can both reach for the same pair. Unlike
// anomalyAnalysis.queue.ts's inFlight Set, this stores the in-flight *promise* itself, since
// regenerateInsightNow needs to await the real outcome even when piggy-backing on an already
// in-progress scan, not just skip silently.
const inFlight = new Map<string, Promise<void>>();

function enqueue(officeId: string, metric: PredictionMetric): Promise<void> {
  const key = insightKey(officeId, metric);
  const existing = inFlight.get(key);
  if (existing) {
    return existing;
  }
  const task = llmQueue.add(() => generateInsight(officeId, metric)).finally(() => inFlight.delete(key));
  inFlight.set(key, task);
  return task;
}

// The eager change-detected regeneration trigger — called after F's scheduled BI/ML refresh, both
// the cron tick and a manual "Refresh now", since both pull fresh data that could move the
// signal. Every office x every metric, compared against its own stored AIInsight.stalenessKey;
// only a real mismatch (including "no row yet") enqueues an actual LLM call — a failed generation
// simply never advances its stalenessKey, so it naturally retries on the next refresh cycle
// without a separate sweep job. Resolves once scanning + enqueuing is done, not once every
// generation finishes.
export async function refreshInsightsForChangedOffices(): Promise<void> {
  const [offices, existingInsights] = await Promise.all([
    listOffices(),
    prisma.aIInsight.findMany({ select: { officeId: true, metric: true, stalenessKey: true } }),
  ]);
  const existingKeysByPair = new Map(existingInsights.map((row) => [insightKey(row.officeId, row.metric), row.stalenessKey]));

  for (const office of offices) {
    for (const metric of ALL_METRICS) {
      const inputs = await computeInsightInputs(office.id, metric);
      if (inputs.signal.predictedValue === null) {
        continue;
      }
      const stalenessKey = computeStalenessKey(inputs);
      if (existingKeysByPair.get(insightKey(office.id, metric)) === stalenessKey) {
        continue;
      }
      enqueue(office.id, metric).catch((error: unknown) => {
        logger.error({ err: error, officeId: office.id, metric }, "Eager insight regeneration failed — will retry next refresh cycle");
      });
    }
  }
}

// The manual "Regenerate insight" trigger — same pattern as F's manual BI/ML refresh, for a fresh
// take without waiting for the next cycle. Deliberately awaits the real outcome and lets a
// failure propagate (see generateInsight's own comment for why). Shares the same
// inFlight map/llmQueue as the eager scan, so a manual regenerate landing mid-scan piggy-backs on
// that in-flight call instead of double-queuing one.
export async function regenerateInsightNow(officeId: string, metric: PredictionMetric): Promise<void> {
  await enqueue(officeId, metric);
}
