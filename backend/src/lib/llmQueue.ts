import PQueue from "p-queue";
import { env } from "../config/env";

// One process-wide queue shared by every LLM workload (anomaly analysis, forecast insights) so
// concurrent callers can't each assume the provider's full capacity to themselves.
//
// concurrency alone doesn't cap load — it limits how many requests run at once, not how fast a
// freed slot refills. interval/intervalCap adds a real token-bucket rate cap, needed since a real
// hosted provider's free tier 429'd almost immediately under concurrency-only limiting.
export const llmQueue = new PQueue({
  concurrency: env.LLM_QUEUE_CONCURRENCY,
  interval: env.LLM_QUEUE_INTERVAL_MS,
  intervalCap: env.LLM_QUEUE_INTERVAL_CAP,
});
