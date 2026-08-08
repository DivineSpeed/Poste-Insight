import type { Request } from "express";
import type { User } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { requireUser } from "./requireUser";

describe("requireUser", () => {
  it("returns req.user when populated", () => {
    const user = { id: "user-1" } as User;
    const req = { user } as Request;

    expect(requireUser(req)).toBe(user);
  });

  it("throws UNAUTHENTICATED when req.user is missing", () => {
    const req = {} as Request;

    expect(() => requireUser(req)).toThrow(/not authenticated/i);
  });
});
