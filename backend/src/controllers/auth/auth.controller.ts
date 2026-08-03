import type { Request, Response } from "express";
import { AUTH_COOKIE_NAME, authCookieOptions, clearAuthCookie } from "../../lib/authCookie";
import { ERROR_CODES } from "../../lib/errorCodes";
import { AppError } from "../../lib/errors";
import * as authService from "../../services/auth/auth.service";
import { loginSchema } from "./auth.controller.schemas";

export async function login(req: Request, res: Response): Promise<void> {
  const { email, password } = loginSchema.parse(req.body);

  const { token, user } = await authService.authenticate(email, password);

  res.cookie(AUTH_COOKIE_NAME, token, authCookieOptions);
  res.json({ success: true, data: { user } });
}

export async function logout(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, "Not authenticated");
  }

  await authService.recordLogout(req.user);
  clearAuthCookie(res);
  res.json({ success: true, data: null });
}
