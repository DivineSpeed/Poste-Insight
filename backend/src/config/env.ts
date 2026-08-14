import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().default(4000),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(1),
  // jsonwebtoken's own "5h"/"2 days"/etc time-span format (see the `ms`
  // package, which both jsonwebtoken and this cookie's maxAge use to parse
  // it). No duration is specified anywhere in the docs, so 8h is a picked
  // default — see changelog.md.
  JWT_EXPIRES_IN: z.string().min(1).default("8h"),
  PASSWORD_PEPPER: z.string().min(1),
  CORS_ORIGIN: z.string().min(1),
  BI_API_BASE_URL: z.string().min(1),
  BI_API_KEY: z.string().min(1),
  KPI_PREDICTIONS_POLL_CRON: z.string().min(1),
  ANOMALIES_POLL_CRON: z.string().min(1),
  // How far back the one-time KPI backfill reaches (kpi.service.ts).
  // Deliberately NOT tied to mock-bi-api's own arbitrary 2-year generated
  // range — API-CONTRACT.md makes no claim about the real BI/ML
  // warehouse's actual historical depth, and asking for more than exists
  // is harmless (the API just returns fewer rows), so the default errs
  // generous (5 years) rather than truncating a real deployment's history.
  KPI_BACKFILL_DAYS: z.coerce.number().default(1825),
  // How far back each recurring poll tick re-fetches/re-upserts — cheap
  // idempotent slack for late corrections/reconciliation on the BI/ML
  // side and for our own downtime between ticks, not a freshness
  // requirement (see kpi.service.ts/anomaly.service.ts). Anomalies' window
  // is shorter than KPI's — an anomaly is one operation being scored by
  // the ML model, plausibly a much shorter lag than a financial/logistics
  // aggregate being reconciled.
  KPI_ROLLING_WINDOW_DAYS: z.coerce.number().default(30),
  ANOMALY_ROLLING_WINDOW_DAYS: z.coerce.number().default(7),
  // How far forward the prediction poll fetches/re-upserts, total (prediction.service.ts).
  // A forward window, not a lookback one — forecasts have no growing history
  // to backfill, so there's no separate KPI_BACKFILL_DAYS-style value here.
  // Deliberately NOT KPI_BACKFILL_DAYS's 5 years — a forecast horizon and a
  // historical lookback aren't the same kind of value: predictions beyond
  // about a year out stop being realistic for a model to produce, where
  // "we might have more history than we think" doesn't have an equivalent
  // upper-bound concern.
  PREDICTION_FORECAST_DAYS: z.coerce.number().default(365),
  // Within PREDICTION_FORECAST_DAYS, how many of the leading days are
  // fetched/stored at daily granularity (the rest at monthly) — see
  // prediction.service.ts's refreshDailyPredictions/refreshMonthlyPredictions.
  PREDICTION_DAILY_WINDOW_DAYS: z.coerce.number().default(30),
  // Always the OpenAI-compatible `/chat/completions` shape at this base —
  // both Ollama and a hosted provider (Mistral, ...) serve that same shape
  // at their own `/v1` root, which is what keeps the provider swap a
  // config-only change (clients/llm/client.ts).
  LLM_API_BASE_URL: z.string().min(1),
  LLM_API_KEY: z.string().optional().default(""),
  LLM_MODEL: z.string().min(1),
  // Caps simultaneous LLM calls (p-queue), shared by every LLM workload
  // (anomaly analysis, AI forecast insights — lib/llmQueue.ts) so a burst
  // from either one can't overwhelm a self-hosted Ollama instance.
  LLM_QUEUE_CONCURRENCY: z.coerce.number().default(3),
  // The actual rate cap (p-queue's interval/intervalCap, a token bucket —
  // concurrency alone doesn't limit how fast a freed slot refills). Default
  // errs conservative (1 request per 5s) — measured against a real hosted
  // provider's free tier, which 429'd almost immediately under
  // concurrency-only limiting against a real backlog.
  LLM_QUEUE_INTERVAL_MS: z.coerce.number().default(5000),
  LLM_QUEUE_INTERVAL_CAP: z.coerce.number().default(1),
  // Re-enqueues anomalies stuck at analysisStatus=PENDING longer than the
  // stale threshold below (a failed LLM call or a restart mid-analysis) —
  // see services/anomaly/anomalyAnalysis.service.ts.
  ANOMALY_ANALYSIS_SWEEP_CRON: z.string().min(1),
  ANOMALY_ANALYSIS_STALE_MINUTES: z.coerce.number().default(15),
  SMTP_HOST: z.string().min(1),
  SMTP_PORT: z.coerce.number(),
  SMTP_FROM: z.string().min(1),
  // How long a password-reveal link (account creation or an Admin-triggered
  // reset — both share one mechanism, see lib/passwordRevealToken.ts) stays
  // redeemable. One shared value for both cases, not two, since the redeem
  // mechanism itself is identical either way.
  PASSWORD_REVEAL_TOKEN_TTL_MINUTES: z.coerce.number().default(1440),
  // How long the reveal page's own "Regenerate" button stays usable after
  // the link above is redeemed (lib/passwordRevealSession.ts) — much
  // shorter than the link's own TTL, since it only needs to cover one
  // active visit to the page, not "hasn't opened the email yet."
  PASSWORD_REVEAL_SESSION_TTL_MINUTES: z.coerce.number().default(10),
  ADMIN_EMAIL: z.string().email(),
  ADMIN_PASSWORD: z.string().min(1),
});

export const env = envSchema.parse(process.env);
