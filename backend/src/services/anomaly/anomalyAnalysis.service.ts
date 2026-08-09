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
    // Not scoped to analysisStatus: "COMPLETED" — enqueuePendingAnalysis/
    // enqueueStalePendingAnalysis have no orderBy, so most same-office
    // siblings in the window are still PENDING when any given anomaly gets
    // processed; scoping to COMPLETED-only left pattern history empty
    // almost always. The prompt only needs occurredAt/details from these
    // rows (anomalyAnalysis.prompts.ts), not their own analysis output.
    //
    // lt: anomaly.occurredAt is required, not optional — a row's presence in
    // the table is driven by ingestion (module F, decoupled from analysis
    // timing per modules.md module I) and by BI/ML-side reconciliation lag
    // (conventions.md: ANOMALY_ROLLING_WINDOW_DAYS is "idempotent slack for
    // late corrections... on the BI/ML side"), neither of which guarantees
    // rows exist in occurredAt order. Without this bound, a same-office row
    // that occurred AFTER this one (but is already ingested) would leak into
    // "history," regardless of analysis processing order — the queue's own
    // dispatch order can't fix this, only a real bound on the query can.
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
