import { Router } from "express";
import * as dataRefreshController from "../controllers/dataRefresh/dataRefresh.controller";
import { requireAuth } from "../middleware/requireAuth";
import { requireRole } from "../middleware/requireRole";

export const dataRefreshRouter = Router();

// Admin-only (modules.md module F, US-17) — an Office Manager never sees
// this control, same gating as the network dashboard it lives next to.
dataRefreshRouter.use(requireAuth, requireRole("ADMIN"));

dataRefreshRouter.get("/status", dataRefreshController.getStatus);
dataRefreshRouter.post("/trigger", dataRefreshController.trigger);
