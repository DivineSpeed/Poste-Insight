import type { Request, Response } from "express";
import rateLimit from "express-rate-limit";
import { ERROR_CODES } from "../lib/errorCodes";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;

function rateLimitedResponse(_req: Request, res: Response): void {
  res.status(429).json({
    success: false,
    error: { message: "Too many login attempts. Try again later.", code: ERROR_CODES.RATE_LIMITED },
  });
}

// Exported standalone so it's unit-testable without spinning up Express —
// normalizes an email the same way regardless of casing/whitespace, so
// "a@b.com" and " A@B.com " share one rate-limit bucket.
export function emailRateLimitKey(req: Request): string {
  const email = (req.body as { email?: unknown } | undefined)?.email;
  return typeof email === "string" ? email.trim().toLowerCase() : "unknown";
}

// Two independent limiters (IP-keyed default, email-keyed custom) — cap
// per modules.md module A's "per email/IP" login rate limiting; either one
// tripping blocks the request. Only failed attempts count
// (skipSuccessfulRequests), so repeated legitimate logins never erode the
// budget. In-memory store, matching this project's single-backend-instance
// architecture (same reasoning as the in-process event bus in module F).
export const loginRateLimitByIp = rateLimit({
  windowMs: WINDOW_MS,
  limit: MAX_ATTEMPTS,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitedResponse,
});

export const loginRateLimitByEmail = rateLimit({
  windowMs: WINDOW_MS,
  limit: MAX_ATTEMPTS,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: emailRateLimitKey,
  handler: rateLimitedResponse,
});
