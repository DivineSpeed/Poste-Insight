import { env } from "../config/env";

// Deliberately much shorter than PASSWORD_REVEAL_TOKEN_TTL_MINUTES — this
// only needs to cover "actively looking at the reveal page," not "hasn't
// checked their email yet."
export function revealSessionExpiryDate(): Date {
  return new Date(Date.now() + env.PASSWORD_REVEAL_SESSION_TTL_MINUTES * 60 * 1000);
}
