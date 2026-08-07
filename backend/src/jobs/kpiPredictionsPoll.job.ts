import cron from "node-cron";
import { env } from "../config/env";
import { logger } from "../lib/logger";
import { prisma } from "../lib/prisma";
import { backfillKpiHistory, refreshKpiRollingWindow } from "../services/kpi/kpi.service";

// Named/env-var'd for the eventual KPI+predictions bundle (modules.md
// module F: "/kpis + /predictions... long interval, one job") but only
// does KPI work for now — /predictions ingestion is Sprint 3 scope
// (alongside module D), see the Sprint 2 planning notes. A
// refreshPredictions() call joins the cron tick below when that lands,
// rather than this being an accidental omission.

// One-time call at startup — full backfill on a genuinely empty cache,
// otherwise just a normal rolling-window refresh (e.g. after a restart
// where data already exists).
export async function initializeKpiPredictionsCache(): Promise<void> {
  const isFirstRun = (await prisma.kpiSnapshot.count()) === 0;
  await (isFirstRun ? backfillKpiHistory() : refreshKpiRollingWindow());
}

// Recurring cron tick — bare try/catch+log, not withRetry: a failed tick
// already gets a fresh attempt on the next scheduled interval, so an
// internal backoff loop would just make one tick block longer for no
// benefit (see kpiPredictionsPoll.job.ts's sibling anomaliesPoll.job.ts and
// the Sprint 2 planning notes for the same reasoning).
export function startKpiPredictionsPollJob(): void {
  cron.schedule(env.KPI_PREDICTIONS_POLL_CRON, () => {
    refreshKpiRollingWindow().catch((error: unknown) => logger.error({ err: error }, "KPI poll failed"));
  });
}
