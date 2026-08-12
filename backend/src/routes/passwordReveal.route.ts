import { Router } from "express";
import * as passwordRevealController from "../controllers/passwordReveal/passwordReveal.controller";

export const passwordRevealRouter = Router();

// Public — invoked from the reveal-link page by a not-yet-authenticated
// recipient (new account or an in-progress reset), per module B's password
// delivery design.
passwordRevealRouter.post("/redeem", passwordRevealController.redeem);
// Also public, gated by the short-lived session redeem() issues — lets the
// page regenerate a fresh password more than once (UX only) without the
// original link itself being reusable.
passwordRevealRouter.post("/regenerate", passwordRevealController.regenerate);
