import { Router } from "express";
import * as authController from "../controllers/auth/auth.controller";
import * as passwordResetController from "../controllers/passwordReset/passwordReset.controller";
import { loginRateLimitByEmail, loginRateLimitByIp } from "../middleware/rateLimit";
import { requireAuth } from "../middleware/requireAuth";

export const authRouter = Router();

authRouter.post("/login", loginRateLimitByIp, loginRateLimitByEmail, authController.login);
authRouter.post("/logout", requireAuth, authController.logout);
authRouter.get("/me", requireAuth, authController.me);
// Public — invoked from the login page by a locked-out user.
authRouter.post("/request-password-reset", passwordResetController.requestReset);
