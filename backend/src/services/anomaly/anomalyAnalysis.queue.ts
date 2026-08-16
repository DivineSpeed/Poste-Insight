import type { Anomaly } from "@prisma/client";
import { env } from "../../config/env";
import { subtractMinutes } from "../../lib/date";
import { llmQueue } from "../../lib/llmQueue";
import { prisma } from "../../lib/prisma";
import { analyzeAnomaly } from "./anomalyAnalysis.service";

// Guards against re-enqueuing an anomaly that's still being processed — the poll job and the
// stale-retry sweep both enqueue independently, and without this a row still legitimately in the
// queue would get a second, duplicate LLM call.
const inFlight = new Set<string>();

function enqueue(anomalies: Anomaly[]): void {
  for (const anomaly of anomalies) {
    if (inFlight.has(anomaly.id)) {
      continue;
    }
    inFlight.add(anomaly.id);
    void llmQueue.add(() => analyzeAnomaly(anomaly).finally(() => inFlight.delete(anomaly.id)));
  }
}

// The happy-path trigger, called right after the poll job upserts — picks up every anomaly not
// yet analyzed, new or old. Resolves once querying + enqueuing is done, not once analysis
// finishes.
export async function enqueuePendingAnalysis(): Promise<void> {
  const pendingAnomalies = await prisma.anomaly.findMany({ where: { analysisStatus: "PENDING" } });
  enqueue(pendingAnomalies);
}

// The recovery trigger, called only by the sweep job — deliberately narrower than
// enqueuePendingAnalysis(): a row PENDING for less than the stale threshold is presumed still
// legitimately in flight (or about to be picked up by the next poll tick), so re-scanning it here
// would be redundant work, not just a no-op via the inFlight guard.
export async function enqueueStalePendingAnalysis(): Promise<void> {
  const staleAnomalies = await prisma.anomaly.findMany({
    where: {
      analysisStatus: "PENDING",
      createdAt: { lt: subtractMinutes(new Date(), env.ANOMALY_ANALYSIS_STALE_MINUTES) },
    },
  });
  enqueue(staleAnomalies);
}
