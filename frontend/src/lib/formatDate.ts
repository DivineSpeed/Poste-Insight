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

// Chart axis labels (pages/dashboard/) need a shorter form than formatDate's
// full date+time — granularity-dependent so a yearly-bucketed trend doesn't
// repeat "01/01" for every point. Inlines the 3-value granularity union
// rather than importing api/dashboard.api.ts's own Granularity type, so
// lib/ (framework/resource-agnostic by convention) doesn't depend on a
// specific api/ resource file — the two stay structurally compatible
// without a real import.
const shortDayFormatter = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit" });
const shortMonthFormatter = new Intl.DateTimeFormat("fr-FR", { month: "short", year: "numeric" });
const shortYearFormatter = new Intl.DateTimeFormat("fr-FR", { year: "numeric" });

export function formatShortDate(value: string, granularity: "daily" | "monthly" | "yearly"): string {
  const date = new Date(value);
  if (granularity === "monthly") {
    return shortMonthFormatter.format(date);
  }
  if (granularity === "yearly") {
    return shortYearFormatter.format(date);
  }
  return shortDayFormatter.format(date);
}

// A stat card's delta-comparison caption (DeltaBadge) — "what period was
// this actually compared against" (modules.md's own stat-card requirement),
// day/month only (no year): the equal-length immediately-preceding period
// metrics.service.ts's previousPeriod() computes is short enough in
// practice that a year would just be repeated noise, not disambiguating
// information.
export function formatDateRange(from: string, to: string): string {
  return `${shortDayFormatter.format(new Date(from))}–${shortDayFormatter.format(new Date(to))}`;
}

// DataRefreshControl's "last refreshed Xs/Xm ago" label (US-17) — the first
// caller needing a relative rather than absolute timestamp. Intl's own
// RelativeTimeFormat handles French pluralization/phrasing natively
// ("il y a 5 secondes" / "il y a 3 minutes"), no hand-rolled bucketing text.
const relativeSecondsFormatter = new Intl.RelativeTimeFormat("fr-FR", { numeric: "auto" });

export function formatRelativeTime(value: string | Date, now: Date = new Date()): string {
  const date = typeof value === "string" ? new Date(value) : value;
  const diffSeconds = Math.round((date.getTime() - now.getTime()) / 1000);

  if (Math.abs(diffSeconds) < 60) {
    return relativeSecondsFormatter.format(diffSeconds, "second");
  }
  const diffMinutes = Math.round(diffSeconds / 60);
  if (Math.abs(diffMinutes) < 60) {
    return relativeSecondsFormatter.format(diffMinutes, "minute");
  }
  const diffHours = Math.round(diffMinutes / 60);
  return relativeSecondsFormatter.format(diffHours, "hour");
}
