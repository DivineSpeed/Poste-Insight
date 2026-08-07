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
