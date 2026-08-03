import jwt from "jsonwebtoken";
import { describe, expect, it } from "vitest";
import { env } from "../config/env";
import { issueToken, verifyToken } from "./jwt";

describe("issueToken / verifyToken", () => {
  it("round-trips the payload", () => {
    const token = issueToken({ sub: "user-1", role: "ADMIN", sv: 0 });

    expect(verifyToken(token)).toEqual({ sub: "user-1", role: "ADMIN", sv: 0 });
  });

  it("rejects a token signed with the wrong secret", () => {
    const tampered = jwt.sign({ sub: "user-1", role: "ADMIN", sv: 0 }, "wrong-secret");

    expect(() => verifyToken(tampered)).toThrow();
  });

  it("rejects an expired token", () => {
    // Backdated `exp` directly in the payload rather than `expiresIn: "0s"`
    // — the latter races jwt.verify's own same-second clock check and can
    // flake as "not yet expired".
    const expired = jwt.sign(
      { sub: "user-1", role: "ADMIN", sv: 0, exp: Math.floor(Date.now() / 1000) - 10 },
      env.JWT_SECRET,
    );

    expect(() => verifyToken(expired)).toThrow();
  });

  it("rejects a token whose payload doesn't match the expected shape", () => {
    const malformed = jwt.sign({ nonsense: true }, env.JWT_SECRET);

    expect(() => verifyToken(malformed)).toThrow();
  });
});
