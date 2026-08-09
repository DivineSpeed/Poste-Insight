import { Router } from "express";
import * as dashboardController from "../controllers/dashboard/dashboard.controller";
import { requireAuth } from "../middleware/requireAuth";
import { requireRole } from "../middleware/requireRole";

export const dashboardRouter = Router();

dashboardRouter.use(requireAuth);

dashboardRouter.get("/office", dashboardController.getOfficeDashboard);
// Network dashboard is Admin-only — modules.md: only an Administrator has a
// network view, an Office Manager only ever sees their own office.
dashboardRouter.get("/network", requireRole("ADMIN"), dashboardController.getNetworkDashboard);
