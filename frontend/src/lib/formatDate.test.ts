import { describe, expect, it } from "vitest";
import { formatRelativeTime } from "./formatDate";

// DataRefreshControl (US-17) is the first caller — bucketed the same way
// the label's requirements describe ("last refreshed Xs/Xm ago").
describe("formatRelativeTime", () => {
  const now = new Date("2026-01-15T12:00:00Z");

  it("formats a few seconds ago in seconds", () => {
    expect(formatRelativeTime(new Date("2026-01-15T11:59:55Z"), now)).toBe("il y a 5 secondes");
  });

  it("formats a few minutes ago in minutes, not seconds", () => {
    expect(formatRelativeTime(new Date("2026-01-15T11:57:00Z"), now)).toBe("il y a 3 minutes");
  });

  it("formats over an hour ago in hours", () => {
    expect(formatRelativeTime(new Date("2026-01-15T09:00:00Z"), now)).toBe("il y a 3 heures");
  });
});
