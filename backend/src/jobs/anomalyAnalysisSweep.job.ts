import cron from "node-cron";
import { env } from "../config/env";
import { logger } from "../lib/logger";
import { enqueueStalePendingAnalysis } from "../services/anomaly/anomalyAnalysis.queue";

// Recovery path for the async analysis queue — sweeps periodically for rows that have been
// pending longer than a stale threshold. Bare try/catch+log, same reasoning as
// anomaliesPoll.job.ts's recurring tick — the sweep's own short interval already provides the
// next retry.
export function startAnomalyAnalysisSweepJob(): void {
  cron.schedule(env.ANOMALY_ANALYSIS_SWEEP_CRON, () => {
    enqueueStalePendingAnalysis().catch((error: unknown) =>
      logger.error({ err: error }, "Anomaly analysis stale-pending sweep failed"),
    );
  });
}
