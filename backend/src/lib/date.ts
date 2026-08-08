// No date library exists in this package (see conventions.md's Dependency
// version notes for the project's general conservatism about adding one) —
// three one-line date operations don't justify adding one. Used by the
// KPI/anomaly poll jobs to compute rolling-window/backfill ranges.
export function formatDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

export function subtractDays(date: Date, days: number): Date {
  return addDays(date, -days);
}

// Minute-granularity sibling of subtractDays — the stale-pending analysis
// sweep's threshold (services/anomaly/anomalyAnalysis.queue.ts) is on the
// order of minutes, not days.
export function subtractMinutes(date: Date, minutes: number): Date {
  const result = new Date(date);
  result.setUTCMinutes(result.getUTCMinutes() - minutes);
  return result;
}
