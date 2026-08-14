import { BiApiUnreachableError } from "../../clients/biApi/client.http";
import { ERROR_CODES } from "../../lib/errorCodes";
import { AppError } from "../../lib/errors";
import { getLastKpiRefreshCompletedAt } from "../../lib/kpiRefreshStatus";
import { logger } from "../../lib/logger";
import { refreshInsightsForChangedOffices } from "../insight/insightGeneration.queue";
import { refreshKpiRollingWindow } from "../kpi/kpi.service";
import { refreshPredictions } from "../prediction/prediction.service";

export interface RefreshStatus {
  lastCompletedAt: Date | null;
  isRefreshing: boolean;
}

// Process-local guard against a double-fire race (module F, US-17) — the
// frontend already self-disables the trigger button for a cooldown window
// after any refresh (cron or manual); this is just the backend-side safety
// net for the rare race that beats that disabled state, not the primary
// mechanism.
let isRefreshing = false;

export function getRefreshStatus(): RefreshStatus {
  return { lastCompletedAt: getLastKpiRefreshCompletedAt(), isRefreshing };
}

// Forces the KPI+predictions poll's next cycle to run immediately instead
// of waiting for its cron schedule (modules.md module F: "closing the
// phase gap" between our poll schedule and the BI/ML side's own ETL
// schedule) — the same pairing kpiPredictionsPoll.job.ts's own recurring
// tick already uses. Used to be KPI-only, from before module D's
// predictions poll existed; left stale until the Forecasts page's own
// "Refresh now" was caught silently never touching predictions. /anomalies
// still isn't included: it already polls every 2 minutes, tight enough
// that a manual trigger adds nothing. A trigger received while one is
// already in flight is a no-op rather than an error, matching the "safety
// net, not primary guard" role of isRefreshing above.
export async function triggerRefresh(): Promise<RefreshStatus> {
  if (isRefreshing) {
    return getRefreshStatus();
  }

  isRefreshing = true;
  try {
    await Promise.all([refreshKpiRollingWindow(), refreshPredictions()]);
  } catch (error) {
    // Only a BiApiUnreachableError (clients/biApi/client.http.ts) is really
    // about the BI/ML source being unreachable — anything else (e.g. a DB
    // failure mid-upsert) is a genuine bug and should surface as the
    // generic INTERNAL_ERROR the centralized errorHandler already produces
    // for an unhandled exception, not be mislabeled as a BI/ML outage.
    if (error instanceof BiApiUnreachableError) {
      logger.error({ err: error }, "Manual KPI refresh failed — BI/ML API unreachable");
      throw new AppError(502, ERROR_CODES.BI_API_UNREACHABLE, "The BI/ML data source is unreachable");
    }
    throw error;
  } finally {
    isRefreshing = false;
  }

  // A distinct concern from the BI/ML fetch above — logged separately so a
  // failure here (a local DB read, or an LLM call inside the eager scan's
  // own enqueue) is never misattributed as a BI/ML outage. Not guarded by
  // isRefreshing: that flag exists to prevent re-triggering the KPI/
  // predictions fetch itself concurrently, not insight generation, whose
  // own in-flight dedup (insightGeneration.queue.ts) already covers a
  // second overlapping scan.
  await refreshInsightsForChangedOffices().catch((error: unknown) => {
    logger.error({ err: error }, "Eager insight refresh scan failed");
  });

  return getRefreshStatus();
}
