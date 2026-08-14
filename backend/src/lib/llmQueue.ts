import PQueue from "p-queue";
import { env } from "../config/env";

// One process-wide queue shared by every LLM workload (anomaly analysis,
// AI forecast insights) — caps simultaneous calls against the same
// provider/self-hosted Ollama instance regardless of which feature
// triggered them, so two independent callers can't each assume they have
// the provider's full capacity to themselves.
//
// concurrency alone isn't enough to actually cap load — it only limits how
// many requests run at once, not how fast a freed slot refills, so a large
// backlog still fires requests back-to-back as fast as each one settles.
// interval/intervalCap adds a real rate cap (a token bucket, not a
// concurrency ceiling) — found live against a real hosted provider's free
// tier, which 429'd on effectively every request under concurrency-only
// limiting.
export const llmQueue = new PQueue({
  concurrency: env.LLM_QUEUE_CONCURRENCY,
  interval: env.LLM_QUEUE_INTERVAL_MS,
  intervalCap: env.LLM_QUEUE_INTERVAL_CAP,
});
