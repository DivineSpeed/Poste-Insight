// Shared in-memory "last KPI refresh completed" timestamp (module F, US-17)
// — set by kpi.service.ts's refreshKpiRollingWindow() regardless of whether
// a node-cron tick or the manual /data-refresh/trigger endpoint called it,
// and read back by dataRefresh.service.ts's status endpoint. Process-local
// by design, same reasoning as every other piece of module F state (single
// backend instance, no need to survive a restart).
let lastCompletedAt: Date | null = null;

export function recordKpiRefreshCompleted(): void {
  lastCompletedAt = new Date();
}

export function getLastKpiRefreshCompletedAt(): Date | null {
  return lastCompletedAt;
}
