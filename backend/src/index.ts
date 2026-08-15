import { createApp } from "./app";
import { env } from "./config/env";
import { startAnomalyAnalysisSweepJob } from "./jobs/anomalyAnalysisSweep.job";
import { initializeAnomaliesCache, startAnomaliesPollJob } from "./jobs/anomaliesPoll.job";
import { initializeKpiPredictionsCache, startKpiPredictionsPollJob } from "./jobs/kpiPredictionsPoll.job";
import { logger } from "./lib/logger";
import { withRetry } from "./lib/withRetry";
import { seedBootstrapAdmin } from "./services/adminBootstrap/adminBootstrap.service";
import { registerNotificationSubscribers } from "./services/notification/notification.service";
import { syncOfficesFromBiApi } from "./services/office/office.service";

async function main() {
  // Blocking, unlike Office sync below: login depends on this account
  // existing, so the server shouldn't report "up" without it. Retried in
  // case Postgres loses the healthcheck-gated `depends_on` ordering anyway
  // (e.g. `docker compose restart backend` alone) — see lib/withRetry.ts.
  await withRetry(seedBootstrapAdmin, {
    onRetry: (attempt, retries) =>
      logger.warn(`Admin seed attempt ${attempt}/${retries} failed, retrying...`),
  });

  // Pure in-process event-bus wiring, no DB/network call of its own — safe
  // to register before the server starts accepting requests, so no
  // anomaly.flagged/password_reset.requested published after this point is
  // ever missed.
  registerNotificationSubscribers();

  const app = createApp();

  app.listen(env.PORT, () => {
    logger.info(`Backend listening on port ${env.PORT}`);
  });

  // Doesn't block server startup — nothing in auth/user management depends
  // on Office data being present. Not pure fire-and-forget though: retried
  // internally, since Office only syncs once at startup with no recurring
  // poll, so losing the same Postgres race here wouldn't crash anything,
  // but would silently leave Office rows missing until the next backend
  // restart. Logged, not thrown, once retries are exhausted.
  withRetry(syncOfficesFromBiApi, {
    onRetry: (attempt, retries) =>
      logger.warn(`Office sync attempt ${attempt}/${retries} failed, retrying...`),
  })
    .then(() => {
      logger.info("Office sync from BI/ML API completed");

      // KpiSnapshot/Anomaly rows both carry a real FK to Office, so their
      // cache init can't run until offices actually exist — chained here
      // rather than fired independently alongside office sync.
      withRetry(initializeKpiPredictionsCache, {
        onRetry: (attempt, retries) =>
          logger.warn(`KPI/predictions cache init attempt ${attempt}/${retries} failed, retrying...`),
      })
        .then(() => logger.info("KPI/predictions cache initialized"))
        .catch((error: unknown) => logger.error({ err: error }, "KPI/predictions cache init failed"))
        .finally(() => startKpiPredictionsPollJob());

      withRetry(initializeAnomaliesCache, {
        onRetry: (attempt, retries) =>
          logger.warn(`Anomalies cache init attempt ${attempt}/${retries} failed, retrying...`),
      })
        .then(() => logger.info("Anomalies cache initialized"))
        .catch((error: unknown) => logger.error({ err: error }, "Anomalies cache init failed"))
        .finally(() => {
          startAnomaliesPollJob();
          startAnomalyAnalysisSweepJob();
        });
    })
    .catch((error: unknown) => logger.error({ err: error }, "Office sync from BI/ML API failed"));
}

main().catch((error: unknown) => {
  logger.error({ err: error }, "Backend startup failed");
  process.exit(1);
});
