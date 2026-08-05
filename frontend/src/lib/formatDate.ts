// French-only scope (implementation-plan.md's locked i18n decision) — no
// new date-library dependency needed, Intl.DateTimeFormat already covers
// it natively. Two real callers immediately (activity-log timestamps,
// passwordResetRequestedAt), not a speculative extraction.
const dateTimeFormatter = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "medium",
  timeStyle: "short",
});

export function formatDate(value: string | Date): string {
  return dateTimeFormatter.format(typeof value === "string" ? new Date(value) : value);
}
