import { describe, expect, it } from "vitest";
import { addDays, formatDateOnly, subtractDays } from "./date";

describe("formatDateOnly", () => {
  it("formats a Date as YYYY-MM-DD", () => {
    expect(formatDateOnly(new Date(Date.UTC(2026, 0, 5)))).toBe("2026-01-05");
  });
});

describe("addDays", () => {
  it("adds days, rolling over month boundaries", () => {
    const result = addDays(new Date(Date.UTC(2026, 0, 30)), 3);
    expect(formatDateOnly(result)).toBe("2026-02-02");
  });

  it("doesn't mutate the input date", () => {
    const input = new Date(Date.UTC(2026, 0, 1));
    addDays(input, 5);
    expect(formatDateOnly(input)).toBe("2026-01-01");
  });
});

describe("subtractDays", () => {
  it("subtracts days, rolling over month boundaries", () => {
    const result = subtractDays(new Date(Date.UTC(2026, 1, 2)), 3);
    expect(formatDateOnly(result)).toBe("2026-01-30");
  });
});
