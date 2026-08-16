import type { CookieOptions, Response } from "express";
import ms from "ms";
import { env } from "../config/env";

export const AUTH_COOKIE_NAME = "poste_insight_session";

// httpOnly + Secure + SameSite per modules.md module A's hardening checklist; Secure relaxed
// outside production since local dev/demo runs over plain HTTP, not TLS. maxAge mirrors
// JWT_EXPIRES_IN purely so the cookie doesn't outlive the JWT — requireAuth already rejects an
// expired JWT regardless, so this isn't a security boundary, just tidiness.
export const authCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: "lax",
  maxAge: ms(env.JWT_EXPIRES_IN as ms.StringValue),
};

// clearCookie must reuse the same path/httpOnly/secure/sameSite options used when setting the
// cookie, but never maxAge — Express re-applies a passed maxAge as a fresh future expiry instead
// of ignoring it, which silently keeps the cookie alive instead of clearing it.
const { maxAge: _maxAge, ...authCookieOptionsForClearing } = authCookieOptions;

export function clearAuthCookie(res: Response): void {
  res.clearCookie(AUTH_COOKIE_NAME, authCookieOptionsForClearing);
}
