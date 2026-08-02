import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env";

// API-CONTRACT.md: "a static API key sent as a header (X-API-Key)". Enforced
// here (not skipped because "it's just a mock") so the backend's real
// request-building code is exercised the same way it will be against the
// coworker's actual API.
export function requireApiKey(req: Request, res: Response, next: NextFunction): void {
  if (req.header("X-API-Key") !== env.BI_API_KEY) {
    res.status(401).json({ error: "Invalid or missing X-API-Key" });
    return;
  }

  next();
}
