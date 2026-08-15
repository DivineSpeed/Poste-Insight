// Single source of truth for every AppError / error-response `code` value
// (see conventions.md's Error handling section) — added retroactively
// after codes were scattered as ad-hoc string literals across services/
// and middleware/ since Sprint 1 began. AppError's `code` param is typed
// against ErrorCode, so a typo here is now a compile error, not a silent
// new, undetected code. The frontend's error handling will reference this
// same list once it exists.
export const ERROR_CODES = {
  // Auth (module A)
  UNAUTHENTICATED: "UNAUTHENTICATED",
  FORBIDDEN: "FORBIDDEN",
  INVALID_CREDENTIALS: "INVALID_CREDENTIALS",
  ACCOUNT_DEACTIVATED: "ACCOUNT_DEACTIVATED",
  RATE_LIMITED: "RATE_LIMITED",

  // Users (module B)
  USER_NOT_FOUND: "USER_NOT_FOUND",
  EMAIL_IN_USE: "EMAIL_IN_USE",
  CANNOT_ACT_ON_SELF: "CANNOT_ACT_ON_SELF",
  LAST_ADMIN: "LAST_ADMIN",
  OFFICE_NOT_ALLOWED_FOR_ADMIN: "OFFICE_NOT_ALLOWED_FOR_ADMIN",
  OFFICE_REQUIRED: "OFFICE_REQUIRED",
  OFFICE_NOT_FOUND: "OFFICE_NOT_FOUND",
  ADMIN_PROMOTION_NOT_ALLOWED: "ADMIN_PROMOTION_NOT_ALLOWED",
  PASSWORD_REVEAL_TOKEN_INVALID: "PASSWORD_REVEAL_TOKEN_INVALID",
  PASSWORD_REVEAL_TOKEN_EXPIRED: "PASSWORD_REVEAL_TOKEN_EXPIRED",
  PASSWORD_REVEAL_SESSION_INVALID: "PASSWORD_REVEAL_SESSION_INVALID",
  PASSWORD_REVEAL_SESSION_EXPIRED: "PASSWORD_REVEAL_SESSION_EXPIRED",

  // Anomaly Alerts (module E)
  ANOMALY_NOT_FOUND: "ANOMALY_NOT_FOUND",

  // Manual data refresh (module F, US-17)
  BI_API_UNREACHABLE: "BI_API_UNREACHABLE",

  // Notifications (module F, US-16)
  NOTIFICATION_NOT_FOUND: "NOTIFICATION_NOT_FOUND",

  // Generic / cross-cutting
  VALIDATION_ERROR: "VALIDATION_ERROR",
  INTERNAL_ERROR: "INTERNAL_ERROR",
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];
