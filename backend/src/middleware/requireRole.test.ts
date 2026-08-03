import type { Request, Response } from "express";
import { describe, expect, it, vi } from "vitest";
import { requireRole } from "./requireRole";

function fakeRequest(user?: { role: "ADMIN" | "OFFICE_MANAGER" }): Request {
  return { user } as unknown as Request;
}

describe("requireRole", () => {
  it("calls next() when the user has one of the allowed roles", () => {
    const next = vi.fn();

    requireRole("ADMIN")(fakeRequest({ role: "ADMIN" }), {} as Response, next);

    expect(next).toHaveBeenCalledOnce();
  });

  it("throws when the user's role isn't in the allowed list", () => {
    const next = vi.fn();

    expect(() => requireRole("ADMIN")(fakeRequest({ role: "OFFICE_MANAGER" }), {} as Response, next)).toThrow();
    expect(next).not.toHaveBeenCalled();
  });

  it("throws when there's no authenticated user at all", () => {
    const next = vi.fn();

    expect(() => requireRole("ADMIN")(fakeRequest(undefined), {} as Response, next)).toThrow();
    expect(next).not.toHaveBeenCalled();
  });
});
