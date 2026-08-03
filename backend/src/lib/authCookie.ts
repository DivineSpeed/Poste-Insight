import type { CookieOptions, Response } from "express";
import ms from "ms";
import { env } from "../config/env";

export const AUTH_COOKIE_NAME = "poste_insight_session";

// httpOnly + Secure + SameSite, per modules.md module A's hardening
// checklist. Secure is relaxed outside production since local dev/demo
// runs over plain HTTP through Docker Compose, not TLS — the cookie would
// otherwise never be sent at all. maxAge mirrors JWT_EXPIRES_IN (via the
// same `ms` package jsonwebtoken itself uses to parse that value) purely
// so the browser doesn't hold onto a cookie past the point the JWT inside
// it has already expired — requireAuth rejects an expired JWT regardless
// of whether the cookie is still present, so this isn't a security
// boundary, just tidiness.
export const authCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: "lax",
  maxAge: ms(env.JWT_EXPIRES_IN as ms.StringValue),
};

// res.clearCookie needs the same path/httpOnly/secure/sameSite attributes
// used when the cookie was set, for the browser to actually match and
// clear it — but NOT maxAge. Express doesn't ignore a maxAge passed to
// clearCookie; it re-applies it as a fresh future expiry, which is the
// opposite of clearing the cookie (caught by auth.controller.test.ts: the
// logout endpoint was silently re-issuing an 8h-valid empty cookie instead
// of expiring it).
const { maxAge: _maxAge, ...authCookieOptionsForClearing } = authCookieOptions;

export function clearAuthCookie(res: Response): void {
  res.clearCookie(AUTH_COOKIE_NAME, authCookieOptionsForClearing);
}
