import express from "express";
import { env } from "./config/env";
import { requireApiKey } from "./middleware/requireApiKey";
import { bureausRouter } from "./routes/bureaus.route";

const app = express();

// No API key required — used for container healthchecks and local sanity
// checks, not part of API-CONTRACT.md.
app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.use("/bureaus", requireApiKey, bureausRouter);

app.listen(env.PORT, () => {
  console.log(`mock-bi-api listening on port ${env.PORT}`);
});
