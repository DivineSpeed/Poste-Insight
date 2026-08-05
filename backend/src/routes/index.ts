import { Router } from "express";
import { authRouter } from "./auth.route";
import { healthRouter } from "./health.route";
import { officesRouter } from "./offices.route";
import { usersRouter } from "./users.route";

export const router = Router();

router.use("/health", healthRouter);
router.use("/auth", authRouter);
router.use("/users", usersRouter);
router.use("/offices", officesRouter);
