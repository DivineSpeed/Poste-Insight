import { Router } from "express";
import * as authController from "../controllers/auth.controller";
import { loginRateLimitByEmail, loginRateLimitByIp } from "../middleware/rateLimit";
import { requireAuth } from "../middleware/requireAuth";

export const authRouter = Router();

authRouter.post("/login", loginRateLimitByIp, loginRateLimitByEmail, authController.login);
authRouter.post("/logout", requireAuth, authController.logout);
