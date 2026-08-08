import type { User } from "@prisma/client";
import type { Request } from "express";
import { ERROR_CODES } from "./errorCodes";
import { AppError } from "./errors";

// requireAuth (mounted ahead of every authenticated route) always populates
// req.user before a controller runs — this is a defensive type-narrowing
// check, not an expected runtime path. Shared by any controller that needs
// the acting user's id/role/officeId, rather than each one hand-rolling the
// same `if (!req.user) throw ...` check.
export function requireUser(req: Request): User {
  if (!req.user) {
    throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, "Not authenticated");
  }
  return req.user;
}
