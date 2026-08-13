import express, { type Express } from "express";
import { requireApiKey } from "./middleware/requireApiKey";
import { anomaliesRouter } from "./routes/anomalies.route";
import { bureausRouter } from "./routes/bureaus.route";
import { kpisRouter } from "./routes/kpis.route";
import { predictionsRouter } from "./routes/predictions.route";

export function createApp(): Express {
  const app = express();

  // No API key required — used for container healthchecks and local
  // sanity checks, not part of API-CONTRACT.md.
  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.use("/bureaus", requireApiKey, bureausRouter);
  app.use("/kpis", requireApiKey, kpisRouter);
  app.use("/anomalies", requireApiKey, anomaliesRouter);
  app.use("/predictions", requireApiKey, predictionsRouter);

  return app;
}
