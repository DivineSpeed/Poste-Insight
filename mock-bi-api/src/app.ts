import express, { type Express } from "express";
import { requireApiKey } from "./middleware/requireApiKey";
import { bureausRouter } from "./routes/bureaus.route";

export function createApp(): Express {
  const app = express();

  // No API key required — used for container healthchecks and local
  // sanity checks, not part of API-CONTRACT.md.
  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.use("/bureaus", requireApiKey, bureausRouter);

  return app;
}
