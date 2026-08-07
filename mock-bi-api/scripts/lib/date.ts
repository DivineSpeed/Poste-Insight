// Shared by generate-kpis.ts and generate-anomalies.ts, both of which build
// a period_start/occurred_at date string from a historyStart anchor +
// dayOffset — extracted once a second real caller needed the same logic
// (conventions.md: "helper functions get their own file... once a second
// real caller needs it").
export function formatDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}
