import { Router } from "express";
import * as anomalyController from "../controllers/anomaly/anomaly.controller";
import { requireAuth } from "../middleware/requireAuth";

export const anomaliesRouter = Router();

// requireAuth only, no requireRole — both Admin and Office Manager consult
// anomaly alerts (module E), each scoped differently by the controller
// itself rather than gated at the router level.
anomaliesRouter.use(requireAuth);

// /stream mounted before /:id — otherwise Express would match "stream" as
// an :id param on the route below it.
anomaliesRouter.get("/stream", anomalyController.stream);
anomaliesRouter.get("/", anomalyController.list);
anomaliesRouter.get("/:id", anomalyController.detail);
