import { Router } from "express";
import * as notificationController from "../controllers/notification/notification.controller";
import { requireAuth } from "../middleware/requireAuth";

export const notificationsRouter = Router();

// requireAuth only, no requireRole — every authenticated user (Admin or
// Office Manager) has their own notification inbox, scoped by the
// controller/service to req.user, never a role gate.
notificationsRouter.use(requireAuth);

// /stream and /read-all mounted before /:id/read — otherwise Express would
// match "stream"/"read-all" as an :id param on the routes below them.
notificationsRouter.get("/stream", notificationController.stream);
notificationsRouter.post("/read-all", notificationController.readAll);
notificationsRouter.get("/", notificationController.list);
notificationsRouter.patch("/:id/read", notificationController.markAsRead);
