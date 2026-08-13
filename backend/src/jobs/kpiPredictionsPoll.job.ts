import cron from "node-cron";
import { env } from "../config/env";
import { logger } from "../lib/logger";
import { prisma } from "../lib/prisma";
import { backfillKpiHistory, refreshKpiRollingWindow } from "../services/kpi/kpi.service";
import { refreshPredictions } from "../services/prediction/prediction.service";

// The KPI+predictions bundle modules.md's module F describes ("/kpis +
// /predictions... long interval, one job"). Predictions have no backfill/
// rolling-window split the way KPI does — a forecast has no growing history
// to backfill. refreshPredictions() itself is a black box from this file's
// perspective (prune expired rows, then fetch/store daily near-term and
// monthly whole-horizon rows independently, deliberately overlapping near
// term — see prediction.service.ts), called the same way at startup and on
// every cron tick alike.

// One-time call at startup — full backfill on a genuinely empty KPI cache,
// otherwise just a normal rolling-window refresh (e.g. after a restart
// where data already exists). Predictions run alongside either branch,
// concurrently — the two fetches are independent of each other.
export async function initializeKpiPredictionsCache(): Promise<void> {
  const isFirstRun = (await prisma.kpiSnapshot.count()) === 0;
  await Promise.all([isFirstRun ? backfillKpiHistory() : refreshKpiRollingWindow(), refreshPredictions()]);
}

// Recurring cron tick — bare try/catch+log, not withRetry: a failed tick
// already gets a fresh attempt on the next scheduled interval, so an
// internal backoff loop would just make one tick block longer for no
// benefit (see kpiPredictionsPoll.job.ts's sibling anomaliesPoll.job.ts and
// the Sprint 2 planning notes for the same reasoning).
export function startKpiPredictionsPollJob(): void {
  cron.schedule(env.KPI_PREDICTIONS_POLL_CRON, () => {
    Promise.all([refreshKpiRollingWindow(), refreshPredictions()]).catch((error: unknown) =>
      logger.error({ err: error }, "KPI/predictions poll failed"),
    );
  });
}
