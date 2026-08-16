import type { Anomaly } from "@prisma/client";
import { z } from "zod";
import { type ChatMessage, generateChatCompletion } from "../../clients/llm/client";
import { subtractDays } from "../../lib/date";
import { publish } from "../../lib/eventBus";
import { logger } from "../../lib/logger";
import { prisma } from "../../lib/prisma";
import { PATTERN_HISTORY_WINDOW_DAYS } from "./anomaly.constants";
import { ANOMALY_ANALYSIS_SYSTEM_PROMPT, buildAnomalyAnalysisUserPrompt } from "./anomalyAnalysis.prompts";

// The model's own JSON output contract — our prompt, not the BI/ML API's wire shape, so this
// validates at the call site rather than living in clients/llm/client.schemas.ts. patternInsight
// is nullable/omittable on purpose — omitted entirely when the history doesn't support a
// conclusion, never forced.
const analysisResultSchema = z.object({
  description: z.string(),
  severity: z.enum(["LOW", "MEDIUM", "HIGH"]),
  patternInsight: z.string().nullable(),
});

// Ingestion and analysis are decoupled on purpose — a slow/hung LLM call must never delay or skip
// the next poll cycle. Never rethrows: on any failure, the row simply stays at
// analysisStatus=PENDING — nothing is lost, since it was already durably written by the poll job.
// anomalyAnalysisSweep.job.ts retries it later.
export async function analyzeAnomaly(anomaly: Anomaly): Promise<void> {
  try {
    // Not scoped to analysisStatus: "COMPLETED" — most same-office siblings in the window are
    // still PENDING when a given anomaly gets processed, so scoping to COMPLETED-only left
    // pattern history empty almost always. The prompt only needs occurredAt/details from these
    // rows, not their own analysis output.
    //
    // lt: anomaly.occurredAt is required, not optional — ingestion order and BI/ML-side
    // reconciliation lag don't guarantee rows exist in occurredAt order. Without this bound, a
    // same-office row that occurred AFTER this one (but is already ingested) would leak into
    // "history," regardless of analysis processing order.
    const recentHistory = await prisma.anomaly.findMany({
      where: {
        officeId: anomaly.officeId,
        id: { not: anomaly.id },
        occurredAt: {
          gte: subtractDays(anomaly.occurredAt, PATTERN_HISTORY_WINDOW_DAYS),
          lt: anomaly.occurredAt,
        },
      },
      orderBy: { occurredAt: "desc" },
    });

    const messages: ChatMessage[] = [
      { role: "system", content: ANOMALY_ANALYSIS_SYSTEM_PROMPT },
      { role: "user", content: buildAnomalyAnalysisUserPrompt(anomaly, recentHistory) },
    ];
    const content = await generateChatCompletion({ messages, jsonResponse: true });
    const result = analysisResultSchema.parse(JSON.parse(content) as unknown);

    const updated = await prisma.anomaly.update({
      where: { id: anomaly.id },
      data: {
        description: result.description,
        severity: result.severity,
        patternInsight: result.patternInsight,
        analysisStatus: "COMPLETED",
      },
    });

    publish("anomaly.flagged", updated);
  } catch (error) {
    logger.error({ err: error, anomalyId: anomaly.id }, "Anomaly analysis failed — left PENDING for the sweep to retry");
  }
}
