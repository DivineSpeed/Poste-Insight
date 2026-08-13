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

export function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export function startOfUtcMonth(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
}

// Date.UTC normalizes a month argument outside 0-11 by rolling the year
// forward/back (month 12 -> January of year+1, month -1 -> December of
// year-1) — safe here specifically because the day argument is always
// fixed at 1, unlike a naive "add one month, keep the same day" computation
// (e.g. Jan 31 + 1 "month" would overflow into March once February can't
// fit day 31). Used by metrics.service.ts's predicted-change/decline
// signal to find the nearest full calendar month on either side of today.
export function startOfNextUtcMonth(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1));
}

export function startOfPreviousUtcMonth(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - 1, 1));
}

// Minute-granularity sibling of subtractDays — the stale-pending analysis
// sweep's threshold (services/anomaly/anomalyAnalysis.queue.ts) is on the
// order of minutes, not days.
export function subtractMinutes(date: Date, minutes: number): Date {
  const result = new Date(date);
  result.setUTCMinutes(result.getUTCMinutes() - minutes);
  return result;
}
