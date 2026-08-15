import { Router } from "express";
import { anomaliesRouter } from "./anomalies.route";
import { authRouter } from "./auth.route";
import { dashboardRouter } from "./dashboard.route";
import { dataRefreshRouter } from "./dataRefresh.route";
import { forecastsRouter } from "./forecasts.route";
import { healthRouter } from "./health.route";
import { insightsRouter } from "./insights.route";
import { notificationsRouter } from "./notifications.route";
import { officesRouter } from "./offices.route";
import { passwordRevealRouter } from "./passwordReveal.route";
import { usersRouter } from "./users.route";

export const router = Router();

router.use("/health", healthRouter);
router.use("/auth", authRouter);
router.use("/users", usersRouter);
router.use("/offices", officesRouter);
router.use("/password-reveal", passwordRevealRouter);
router.use("/anomalies", anomaliesRouter);
router.use("/dashboard", dashboardRouter);
router.use("/forecasts", forecastsRouter);
router.use("/insights", insightsRouter);
router.use("/data-refresh", dataRefreshRouter);
router.use("/notifications", notificationsRouter);
