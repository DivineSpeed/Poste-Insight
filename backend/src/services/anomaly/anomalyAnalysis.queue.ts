import type { Anomaly } from "@prisma/client";
import PQueue from "p-queue";
import { env } from "../../config/env";
import { subtractMinutes } from "../../lib/date";
import { prisma } from "../../lib/prisma";
import { analyzeAnomaly } from "./anomalyAnalysis.service";

// Caps simultaneous LLM calls (modules.md module I: "a burst of anomalies
// in one poll cycle can't overwhelm a self-hosted Ollama instance"). One
// process-wide queue, not per-call — every enqueue below shares it.
//
// concurrency alone isn't enough to actually satisfy that "can't overwhelm"
// intent — it only caps how many requests run at once, not how fast a
// finished slot gets refilled, so a large backlog (e.g. every anomaly
// backfilled while no LLM was configured) still fires requests back-to-back
// as fast as each one settles. interval/intervalCap adds a real rate cap
// (a token bucket, not a concurrency ceiling) — found live against a real
// hosted provider's free tier, which 429'd on effectively every request
// under concurrency-only limiting.
const queue = new PQueue({
  concurrency: env.LLM_ANALYSIS_CONCURRENCY,
  interval: env.LLM_ANALYSIS_INTERVAL_MS,
  intervalCap: env.LLM_ANALYSIS_INTERVAL_CAP,
});

// Guards against re-enqueuing an anomaly that's still being processed —
// jobs/anomaliesPoll.job.ts (after each poll tick) and
// anomalyAnalysisSweep.job.ts (the stale-retry sweep) both enqueue
// independently, and without this a row still legitimately sitting in the
// queue would get a second, duplicate LLM call queued for it.
const inFlight = new Set<string>();

function enqueue(anomalies: Anomaly[]): void {
  for (const anomaly of anomalies) {
    if (inFlight.has(anomaly.id)) {
      continue;
    }
    inFlight.add(anomaly.id);
    void queue.add(() => analyzeAnomaly(anomaly).finally(() => inFlight.delete(anomaly.id)));
  }
}

// The happy-path trigger, called right after jobs/anomaliesPoll.job.ts
// upserts — picks up every anomaly not yet analyzed, new or old. Resolves
// once querying + enqueuing is done, not once analysis finishes (modules.md:
// "F hands the row off... without waiting for it").
export async function enqueuePendingAnalysis(): Promise<void> {
  const pendingAnomalies = await prisma.anomaly.findMany({ where: { analysisStatus: "PENDING" } });
  enqueue(pendingAnomalies);
}

// The recovery trigger, called only by anomalyAnalysisSweep.job.ts —
// deliberately narrower than enqueuePendingAnalysis(): a row that's been
// PENDING for less than the stale threshold is presumed still legitimately
// in flight (or about to be picked up by the next regular poll tick), so
// re-scanning it here would be redundant work, not just a no-op via the
// inFlight guard (modules.md: "not every pending row on every sweep — that
// would re-queue anomalies still legitimately sitting in the... queue").
export async function enqueueStalePendingAnalysis(): Promise<void> {
  const staleAnomalies = await prisma.anomaly.findMany({
    where: {
      analysisStatus: "PENDING",
      createdAt: { lt: subtractMinutes(new Date(), env.ANOMALY_ANALYSIS_STALE_MINUTES) },
    },
  });
  enqueue(staleAnomalies);
}
