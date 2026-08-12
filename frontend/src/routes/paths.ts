export const ROUTES = {
  LOGIN: "/login",
  HOME: "/",
  FORECASTS: "/forecasts",
  ANOMALIES: "/anomalies",
  USERS: "/users",
  // Public, standalone — no session exists yet for whoever opens this link
  // (a brand-new account or a locked-out user mid-reset). Its path is also
  // hardcoded on the backend (backend/src/lib/passwordRevealToken.ts's
  // buildRevealUrl) since the two can't share a generated constant across
  // packages — keep both in sync by hand if this ever changes.
  REVEAL_PASSWORD: "/reveal-password",
} as const;
