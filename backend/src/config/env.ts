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
  LLM_API_BASE_URL: z.string().min(1),
  LLM_API_KEY: z.string().optional().default(""),
  SMTP_HOST: z.string().min(1),
  SMTP_PORT: z.coerce.number(),
  SMTP_FROM: z.string().min(1),
  ADMIN_EMAIL: z.string().email(),
  ADMIN_PASSWORD: z.string().min(1),
});

export const env = envSchema.parse(process.env);
