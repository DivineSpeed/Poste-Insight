import pino from "pino";
import { env } from "../config/env";

// Single logger instance for the whole backend — application code imports
// this, never `console.*` directly (same "goes through one centralized
// thing" pattern as `env`/`prisma`). Pretty-printed in development/test for
// a human to read in `docker compose logs`; plain structured JSON in
// production, since that's the shape a future log aggregator would want.
export const logger = pino({
  level: env.LOG_LEVEL,
  transport:
    env.NODE_ENV === "production"
      ? undefined
      : { target: "pino-pretty", options: { colorize: true, translateTime: "HH:MM:ss" } },
});
