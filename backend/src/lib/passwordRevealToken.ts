import { env } from "../config/env";

export function revealTokenExpiryDate(): Date {
  return new Date(Date.now() + env.PASSWORD_REVEAL_TOKEN_TTL_MINUTES * 60 * 1000);
}

// env.CORS_ORIGIN is already "the frontend's own origin" (implementation-
// plan.md's CORS row) — reused here instead of a second FRONTEND_URL var.
// The "/reveal-password" path itself is a one-off literal: it has to stay
// in sync with frontend/src/routes/paths.ts's ROUTES.REVEAL_PASSWORD, which
// isn't worth a generator for a single string.
export function buildRevealUrl(token: string): string {
  return `${env.CORS_ORIGIN}/reveal-password?token=${token}`;
}
