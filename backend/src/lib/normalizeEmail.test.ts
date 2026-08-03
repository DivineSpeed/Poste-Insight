import { describe, expect, it } from "vitest";
import { normalizeEmail } from "./normalizeEmail";

describe("normalizeEmail", () => {
  it("lowercases and trims", () => {
    expect(normalizeEmail("  Admin@Example.com  ")).toBe("admin@example.com");
  });

  it("is a no-op for an already-normalized email", () => {
    expect(normalizeEmail("admin@example.com")).toBe("admin@example.com");
  });
});
