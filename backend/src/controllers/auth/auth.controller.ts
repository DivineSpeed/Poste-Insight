import type { Request, Response } from "express";
import { AUTH_COOKIE_NAME, authCookieOptions, clearAuthCookie } from "../../lib/authCookie";
import { requireUser } from "../../lib/requireUser";
import * as authService from "../../services/auth/auth.service";
import { loginSchema } from "./auth.controller.schemas";

export async function login(req: Request, res: Response): Promise<void> {
  const { email, password } = loginSchema.parse(req.body);

  const { token, user } = await authService.authenticate(email, password);

  res.cookie(AUTH_COOKIE_NAME, token, authCookieOptions);
  res.json({ success: true, data: { user } });
}

export async function logout(req: Request, res: Response): Promise<void> {
  const user = requireUser(req);

  await authService.recordLogout(user);
  clearAuthCookie(res);
  res.json({ success: true, data: null });
}

// Lets the frontend restore session state (who's logged in, their role) on
// load/refresh — the JWT itself is httpOnly and unreadable from JS, so this
// is the only way that isn't duplicating security-relevant state client-side.
// Sits behind requireAuth (routes/auth.route.ts), which already re-validates
// the session on every request, so req.user is guaranteed populated here.
export function me(req: Request, res: Response): void {
  const user = requireUser(req);

  res.json({ success: true, data: { user: authService.toSessionUser(user) } });
}
