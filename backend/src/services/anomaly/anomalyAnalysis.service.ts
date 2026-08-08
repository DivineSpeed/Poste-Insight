import type { Anomaly } from "@prisma/client";
import { z } from "zod";
import { type ChatMessage, generateChatCompletion } from "../../clients/llm/client";
import { subtractDays } from "../../lib/date";
import { publish } from "../../lib/eventBus";
import { logger } from "../../lib/logger";
import { prisma } from "../../lib/prisma";
import { PATTERN_HISTORY_WINDOW_DAYS } from "./anomaly.constants";
import { ANOMALY_ANALYSIS_SYSTEM_PROMPT, buildAnomalyAnalysisUserPrompt } from "./anomalyAnalysis.prompts";

// The model's own JSON output contract — our prompt (anomalyAnalysis.
// prompts.ts), not the BI/ML API's wire shape, so this validates at the
// call site rather than living in clients/llm/client.schemas.ts (see
// client.ts's own comment on that split). patternInsight is nullable/
// omittable on purpose — modules.md: "omitted entirely when the history
// doesn't actually support a conclusion — never forced."
const analysisResultSchema = z.object({
  description: z.string(),
  severity: z.enum(["LOW", "MEDIUM", "HIGH"]),
  patternInsight: z.string().nullable(),
});

// Ingestion (jobs/anomaliesPoll.job.ts) and analysis are decoupled on
// purpose (modules.md module I) — a slow/hung LLM call must never delay or
// skip the next poll cycle. Never rethrows: on any failure (network, a
// non-JSON/schema-invalid model response), the row simply stays at
// analysisStatus=PENDING — nothing is lost, since it was already durably
// written by the poll job. anomalyAnalysisSweep.job.ts retries it later.
export async function analyzeAnomaly(anomaly: Anomaly): Promise<void> {
  try {
    const recentHistory = await prisma.anomaly.findMany({
      where: {
        officeId: anomaly.officeId,
        id: { not: anomaly.id },
        analysisStatus: "COMPLETED",
        occurredAt: { gte: subtractDays(anomaly.occurredAt, PATTERN_HISTORY_WINDOW_DAYS) },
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
