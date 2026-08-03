import type { NextFunction, Request, Response } from "express";
import { AUTH_COOKIE_NAME } from "../lib/authCookie";
import { ERROR_CODES } from "../lib/errorCodes";
import { AppError } from "../lib/errors";
import { verifyToken } from "../lib/jwt";
import { prisma } from "../lib/prisma";

// Re-checked on every request, not just at login — this single check is
// what makes deactivation and force-logout (both bump sessionVersion) take
// effect immediately instead of only blocking future logins. See
// modules.md module A.
export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const token = req.cookies as Record<string, string | undefined> | undefined;
  const rawToken = token?.[AUTH_COOKIE_NAME];
  if (!rawToken) {
    throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, "Not authenticated");
  }

  let payload;
  try {
    payload = verifyToken(rawToken);
  } catch {
    throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, "Invalid or expired session");
  }

  const user = await prisma.user.findUnique({ where: { id: payload.sub } });
  if (!user || !user.isActive || user.sessionVersion !== payload.sv) {
    throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, "Session no longer valid");
  }

  req.user = user;
  next();
}
