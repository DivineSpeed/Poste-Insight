import cron from "node-cron";
import { env } from "../config/env";
import { logger } from "../lib/logger";
import { prisma } from "../lib/prisma";
import { backfillAnomalyHistory, refreshAnomalyRollingWindow } from "../services/anomaly/anomaly.service";
import { enqueuePendingAnalysis } from "../services/anomaly/anomalyAnalysis.queue";

// One-time call at startup — full backfill on a genuinely empty cache, otherwise just a normal
// rolling-window refresh. Either way, hands off whatever's still analysisStatus=PENDING to the
// analysis queue (decoupled, not awaited to completion).
export async function initializeAnomaliesCache(): Promise<void> {
  const isFirstRun = (await prisma.anomaly.count()) === 0;
  await (isFirstRun ? backfillAnomalyHistory() : refreshAnomalyRollingWindow());
  await enqueuePendingAnalysis();
}

// Recurring cron tick — bare try/catch+log, not withRetry: the short ANOMALIES_POLL_CRON
// interval already provides a fresh retry.
export function startAnomaliesPollJob(): void {
  cron.schedule(env.ANOMALIES_POLL_CRON, () => {
    refreshAnomalyRollingWindow()
      .then(() => enqueuePendingAnalysis())
      .catch((error: unknown) => logger.error({ err: error }, "Anomalies poll failed"));
  });
}
