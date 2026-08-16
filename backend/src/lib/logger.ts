import pino from "pino";
import { env } from "../config/env";

// Single logger instance — application code imports this, never `console.*` directly. Pretty-
// printed outside production for `docker compose logs`; plain structured JSON in production, the
// shape a log aggregator would want.
export const logger = pino({
  level: env.LOG_LEVEL,
  transport:
    env.NODE_ENV === "production"
      ? undefined
      : { target: "pino-pretty", options: { colorize: true, translateTime: "HH:MM:ss" } },
});
