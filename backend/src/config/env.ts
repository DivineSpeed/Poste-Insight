import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().default(4000),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(1),
  // jsonwebtoken's own duration format (via the `ms` package, also used by authCookie.ts's
  // maxAge). No duration is specified anywhere in the docs — 8h is a picked default.
  JWT_EXPIRES_IN: z.string().min(1).default("8h"),
  PASSWORD_PEPPER: z.string().min(1),
  CORS_ORIGIN: z.string().min(1),
  BI_API_BASE_URL: z.string().min(1),
  BI_API_KEY: z.string().min(1),
  KPI_PREDICTIONS_POLL_CRON: z.string().min(1),
  ANOMALIES_POLL_CRON: z.string().min(1),
  // How far back the one-time KPI backfill reaches — deliberately not tied to mock-bi-api's own
  // generated range; see conventions.md's Centralized values table for the full reasoning.
  KPI_BACKFILL_DAYS: z.coerce.number().default(1825),
  // How far back each recurring poll re-fetches/re-upserts — idempotent slack for late
  // corrections, not a freshness requirement. Anomaly's window is shorter than KPI's since an
  // anomaly reflects one ML-scored operation, not a reconciled financial/logistics aggregate.
  KPI_ROLLING_WINDOW_DAYS: z.coerce.number().default(30),
  ANOMALY_ROLLING_WINDOW_DAYS: z.coerce.number().default(7),
  // How far forward the prediction poll fetches, total — a forward window, not a lookback, so
  // there's no KPI_BACKFILL_DAYS-style value here. Deliberately not 5 years like that one: a
  // forecast horizon and a historical lookback aren't the same kind of value — predictions far
  // out stop being realistic for a model to produce, which a lookback has no equivalent for.
  PREDICTION_FORECAST_DAYS: z.coerce.number().default(365),
  // Within PREDICTION_FORECAST_DAYS, how many leading days are stored at daily granularity (the
  // rest at monthly).
  PREDICTION_DAILY_WINDOW_DAYS: z.coerce.number().default(30),
  // Always the OpenAI-compatible `/chat/completions` shape at this base — both Ollama and a
  // hosted provider serve it at their own `/v1` root, keeping a provider swap a config-only change.
  LLM_API_BASE_URL: z.string().min(1),
  LLM_API_KEY: z.string().optional().default(""),
  LLM_MODEL: z.string().min(1),
  // Caps simultaneous LLM calls, shared by every LLM workload so a burst from one feature can't
  // overwhelm a self-hosted Ollama instance.
  LLM_QUEUE_CONCURRENCY: z.coerce.number().default(3),
  // The actual rate cap (a token bucket, not a concurrency ceiling) — concurrency alone doesn't
  // limit how fast a freed slot refills. Default errs conservative since a real hosted provider's
  // free tier 429'd almost immediately under concurrency-only limiting.
  LLM_QUEUE_INTERVAL_MS: z.coerce.number().default(5000),
  LLM_QUEUE_INTERVAL_CAP: z.coerce.number().default(1),
  // Re-enqueues anomalies stuck at analysisStatus=PENDING past the stale threshold below (a
  // failed LLM call or a restart mid-analysis).
  ANOMALY_ANALYSIS_SWEEP_CRON: z.string().min(1),
  ANOMALY_ANALYSIS_STALE_MINUTES: z.coerce.number().default(15),
  SMTP_HOST: z.string().min(1),
  SMTP_PORT: z.coerce.number(),
  SMTP_FROM: z.string().min(1),
  // How long a password-reveal link (account creation or an Admin-triggered reset) stays
  // redeemable — one shared value for both, since the redeem mechanism is identical either way.
  PASSWORD_REVEAL_TOKEN_TTL_MINUTES: z.coerce.number().default(1440),
  // How long the reveal page's own "Regenerate" button stays usable after the link above is
  // redeemed — much shorter than the link's TTL, since it only covers one active visit to the
  // page, not "hasn't opened the email yet."
  PASSWORD_REVEAL_SESSION_TTL_MINUTES: z.coerce.number().default(10),
  ADMIN_EMAIL: z.string().email(),
  ADMIN_PASSWORD: z.string().min(1),
});

export const env = envSchema.parse(process.env);
