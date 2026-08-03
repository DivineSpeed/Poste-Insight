import type { UserRole } from "@prisma/client";
import type { NextFunction, Request, Response } from "express";
import { ERROR_CODES } from "../lib/errorCodes";
import { AppError } from "../lib/errors";

// Runs after requireAuth — relies on req.user already being populated.
export function requireRole(...roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user || !roles.includes(req.user.role)) {
      throw new AppError(403, ERROR_CODES.FORBIDDEN, "You don't have permission to perform this action");
    }
    next();
  };
}
