import { Router } from "express";
import * as insightController from "../controllers/insight/insight.controller";
import { requireAuth } from "../middleware/requireAuth";

export const insightsRouter = Router();

insightsRouter.use(requireAuth);

insightsRouter.get("/office", insightController.getOfficeInsights);
// Both roles may regenerate — an Office Manager only their own office, an
// Administrator any office (modules.md module I) — the per-office access
// check happens inside the controller, not a router-level requireRole gate.
insightsRouter.post("/regenerate", insightController.regenerateInsight);
