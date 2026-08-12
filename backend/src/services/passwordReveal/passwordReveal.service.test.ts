import { beforeEach, describe, expect, it } from "vitest";
import { hashOpaqueToken } from "../../lib/opaqueToken";
import { hashPassword } from "../../lib/password";
import { prisma } from "../../lib/prisma";
import { resetDatabase } from "../../test/resetDatabase";
import { consumeRevealToken, issueRevealSession, issueRevealToken, validateRevealSession } from "./passwordReveal.service";

async function createTestUser(email: string) {
  return prisma.user.create({
    data: { email, fullName: "Test User", role: "OFFICE_MANAGER", passwordHash: await hashPassword("irrelevant") },
  });
}

beforeEach(async () => {
  await resetDatabase();
});

describe("issueRevealToken", () => {
  it("creates a hashed-at-rest, not-yet-used token for the user", async () => {
    const user = await createTestUser("new@example.com");

    const token = await issueRevealToken(user.id);

    const record = await prisma.passwordRevealToken.findUniqueOrThrow({
      where: { tokenHash: hashOpaqueToken(token) },
    });
    expect(record.userId).toBe(user.id);
    expect(record.usedAt).toBeNull();
    expect(record.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it("invalidates a still-outstanding token from a prior call", async () => {
    const user = await createTestUser("repeat@example.com");

    const firstToken = await issueRevealToken(user.id);
    await issueRevealToken(user.id);

    await expect(consumeRevealToken(firstToken)).rejects.toMatchObject({ code: "PASSWORD_REVEAL_TOKEN_INVALID" });
  });
});

describe("consumeRevealToken", () => {
  it("resolves the userId and marks the token used", async () => {
    const user = await createTestUser("redeem@example.com");
    const token = await issueRevealToken(user.id);

    const result = await consumeRevealToken(token);

    expect(result.userId).toBe(user.id);
    const record = await prisma.passwordRevealToken.findUniqueOrThrow({
      where: { tokenHash: hashOpaqueToken(token) },
    });
    expect(record.usedAt).not.toBeNull();
  });

  it("rejects an unknown token", async () => {
    await expect(consumeRevealToken("not-a-real-token")).rejects.toMatchObject({
      statusCode: 404,
      code: "PASSWORD_REVEAL_TOKEN_INVALID",
    });
  });

  it("rejects a token that's already been redeemed", async () => {
    const user = await createTestUser("used@example.com");
    const token = await issueRevealToken(user.id);
    await consumeRevealToken(token);

    await expect(consumeRevealToken(token)).rejects.toMatchObject({
      statusCode: 404,
      code: "PASSWORD_REVEAL_TOKEN_INVALID",
    });
  });

  it("rejects an expired token", async () => {
    const user = await createTestUser("expired@example.com");
    const token = await issueRevealToken(user.id);
    await prisma.passwordRevealToken.update({
      where: { tokenHash: hashOpaqueToken(token) },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    await expect(consumeRevealToken(token)).rejects.toMatchObject({
      statusCode: 410,
      code: "PASSWORD_REVEAL_TOKEN_EXPIRED",
    });
  });
});

describe("issueRevealSession", () => {
  it("creates a hashed-at-rest session for the user", async () => {
    const user = await createTestUser("session@example.com");

    const sessionToken = await issueRevealSession(user.id);

    const record = await prisma.passwordRevealSession.findUniqueOrThrow({
      where: { sessionHash: hashOpaqueToken(sessionToken) },
    });
    expect(record.userId).toBe(user.id);
    expect(record.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it("replaces a still-outstanding session from a prior call (at most one live grant per user)", async () => {
    const user = await createTestUser("repeat-session@example.com");

    const firstSession = await issueRevealSession(user.id);
    await issueRevealSession(user.id);

    await expect(validateRevealSession(firstSession)).rejects.toMatchObject({ code: "PASSWORD_REVEAL_SESSION_INVALID" });
    expect(await prisma.passwordRevealSession.count({ where: { userId: user.id } })).toBe(1);
  });
});

describe("validateRevealSession", () => {
  it("resolves the userId without consuming the session (reusable until expiry)", async () => {
    const user = await createTestUser("reuse@example.com");
    const sessionToken = await issueRevealSession(user.id);

    const first = await validateRevealSession(sessionToken);
    const second = await validateRevealSession(sessionToken);

    expect(first.userId).toBe(user.id);
    expect(second.userId).toBe(user.id);
  });

  it("rejects an unknown session token", async () => {
    await expect(validateRevealSession("not-a-real-session")).rejects.toMatchObject({
      statusCode: 404,
      code: "PASSWORD_REVEAL_SESSION_INVALID",
    });
  });

  it("rejects an expired session", async () => {
    const user = await createTestUser("expired-session@example.com");
    const sessionToken = await issueRevealSession(user.id);
    await prisma.passwordRevealSession.update({
      where: { sessionHash: hashOpaqueToken(sessionToken) },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    await expect(validateRevealSession(sessionToken)).rejects.toMatchObject({
      statusCode: 410,
      code: "PASSWORD_REVEAL_SESSION_EXPIRED",
    });
  });
});
