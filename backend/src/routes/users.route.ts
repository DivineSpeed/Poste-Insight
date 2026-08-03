import { Router } from "express";
import * as userController from "../controllers/user/user.controller";
import { requireAuth } from "../middleware/requireAuth";
import { requireRole } from "../middleware/requireRole";

export const usersRouter = Router();

// Every route here is Admin-only (module B: only an Admin manages users).
usersRouter.use(requireAuth, requireRole("ADMIN"));

usersRouter.get("/", userController.list);
usersRouter.post("/", userController.create);
usersRouter.get("/:id", userController.detail);
usersRouter.patch("/:id", userController.edit);
usersRouter.patch("/:id/active", userController.setActive);
usersRouter.post("/:id/force-logout", userController.forceLogout);
usersRouter.post("/:id/reset-password", userController.resetPassword);
usersRouter.delete("/:id", userController.remove);
