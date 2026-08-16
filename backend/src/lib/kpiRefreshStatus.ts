// Shared in-memory "last KPI refresh completed" timestamp — set regardless of whether a cron tick
// or the manual data-refresh endpoint triggered it. Process-local by design, matching the rest of
// this module's state (single backend instance, no need to survive a restart).
let lastCompletedAt: Date | null = null;

export function recordKpiRefreshCompleted(): void {
  lastCompletedAt = new Date();
}

export function getLastKpiRefreshCompletedAt(): Date | null {
  return lastCompletedAt;
}
