import { env } from "../config/env";

export function revealTokenExpiryDate(): Date {
  return new Date(Date.now() + env.PASSWORD_REVEAL_TOKEN_TTL_MINUTES * 60 * 1000);
}

// env.CORS_ORIGIN doubles as the frontend's own origin — reused here instead of a second
// FRONTEND_URL var. The "/reveal-password" path has to stay in sync with the frontend's
// ROUTES.REVEAL_PASSWORD by hand, not worth a generator for one string.
export function buildRevealUrl(token: string): string {
  return `${env.CORS_ORIGIN}/reveal-password?token=${token}`;
}
