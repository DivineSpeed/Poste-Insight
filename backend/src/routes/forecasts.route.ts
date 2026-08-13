import { Router } from "express";
import * as forecastController from "../controllers/forecast/forecast.controller";
import { requireAuth } from "../middleware/requireAuth";
import { requireRole } from "../middleware/requireRole";

export const forecastsRouter = Router();

forecastsRouter.use(requireAuth);

forecastsRouter.get("/office", forecastController.getOfficeForecast);
// Network forecast is Admin-only — same reasoning as dashboard.route.ts's
// network endpoint (modules.md: only an Administrator has a network view).
forecastsRouter.get("/network", requireRole("ADMIN"), forecastController.getNetworkForecast);
