// Granularity auto-selection thresholds (modules.md module C: "auto-selected
// from the chosen date range... manual override available"). Shared by both
// dashboard endpoints (dashboard.controller.ts's resolveGranularity), so
// centralized here rather than duplicated per handler.
export const GRANULARITY_DAILY_MAX_DAYS = 62;
export const GRANULARITY_MONTHLY_MAX_DAYS = 730;
