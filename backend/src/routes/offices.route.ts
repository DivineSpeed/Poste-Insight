import { Router } from "express";
import * as officeController from "../controllers/office/office.controller";
import { requireAuth } from "../middleware/requireAuth";
import { requireRole } from "../middleware/requireRole";

export const officesRouter = Router();

// Admin-only for now — every current caller is an Admin-only view. Revisit if a later view needs
// this from an Office-Manager-facing page too.
officesRouter.use(requireAuth, requireRole("ADMIN"));

officesRouter.get("/", officeController.list);
