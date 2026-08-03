import { describe, expect, it } from "vitest";
import { generatePassword, hashPassword, verifyPassword } from "./password";

describe("hashPassword / verifyPassword", () => {
  it("verifies a hash against the same plaintext it was created from", async () => {
    const hash = await hashPassword("correct horse battery staple");
    expect(await verifyPassword(hash, "correct horse battery staple")).toBe(true);
  });

  it("rejects the wrong plaintext", async () => {
    const hash = await hashPassword("correct horse battery staple");
    expect(await verifyPassword(hash, "wrong password")).toBe(false);
  });

  it("produces an argon2id hash", async () => {
    const hash = await hashPassword("correct horse battery staple");
    expect(hash.startsWith("$argon2id$")).toBe(true);
  });
});

describe("generatePassword", () => {
  it("generates a 16-character password", () => {
    expect(generatePassword()).toHaveLength(16);
  });

  it("generates a different password on each call", () => {
    expect(generatePassword()).not.toBe(generatePassword());
  });
});
