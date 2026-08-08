import cron from "node-cron";
import { env } from "../config/env";
import { logger } from "../lib/logger";
import { enqueueStalePendingAnalysis } from "../services/anomaly/anomalyAnalysis.queue";

// Recovery path for module I's async analysis (modules.md: "the DB is the
// queue... a node-cron job sweeps every 5–10 minutes for rows that have
// been pending for longer than a stale threshold"). Bare try/catch+log,
// same reasoning as anomaliesPoll.job.ts's recurring tick — the sweep's own
// short interval already provides the next retry.
export function startAnomalyAnalysisSweepJob(): void {
  cron.schedule(env.ANOMALY_ANALYSIS_SWEEP_CRON, () => {
    enqueueStalePendingAnalysis().catch((error: unknown) =>
      logger.error({ err: error }, "Anomaly analysis stale-pending sweep failed"),
    );
  });
}
