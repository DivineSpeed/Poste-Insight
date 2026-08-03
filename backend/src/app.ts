// Must be the first import — patches Express's Router to auto-catch
// rejected promises from async route handlers/middleware into
// errorHandler.ts, since Express 4 itself doesn't. See changelog.md.
import "express-async-errors";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import pinoHttp from "pino-http";
import { env } from "./config/env";
import { logger } from "./lib/logger";
import { errorHandler } from "./middleware/errorHandler";
import { router } from "./routes";

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }));
  app.use(pinoHttp({ logger }));
  app.use(cookieParser());
  app.use(express.json());

  app.use(router);

  app.use(errorHandler);

  return app;
}
