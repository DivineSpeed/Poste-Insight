import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../app";
import { hashOpaqueToken } from "../../lib/opaqueToken";
import { hashPassword, verifyPassword } from "../../lib/password";
import { prisma } from "../../lib/prisma";
import { issueRevealSession, issueRevealToken } from "../../services/passwordReveal/passwordReveal.service";
import { resetDatabase } from "../../test/resetDatabase";

const app = createApp();

async function createTestUser(email: string) {
  return prisma.user.create({
    data: { email, fullName: "Reveal Target", role: "OFFICE_MANAGER", passwordHash: await hashPassword("original") },
  });
}

beforeEach(async () => {
  await resetDatabase();
});

describe("POST /password-reveal/redeem", () => {
  it("is public — works with no auth cookie", async () => {
    const user = await createTestUser("public@example.com");
    const token = await issueRevealToken(user.id);

    const response = await request(app).post("/password-reveal/redeem").send({ token });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
  });

  it("regenerates the password, issues a regenerate session, and the password actually authenticates", async () => {
    const user = await createTestUser("redeem@example.com");
    const token = await issueRevealToken(user.id);

    const response = await request(app).post("/password-reveal/redeem").send({ token });

    expect(response.body.data).toEqual({
      email: user.email,
      fullName: user.fullName,
      password: expect.any(String),
      sessionToken: expect.any(String),
    });
    const raw = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(await verifyPassword(raw.passwordHash, response.body.data.password as string)).toBe(true);
  });

  it("rejects redeeming the same token twice", async () => {
    const user = await createTestUser("twice@example.com");
    const token = await issueRevealToken(user.id);

    await request(app).post("/password-reveal/redeem").send({ token });
    const second = await request(app).post("/password-reveal/redeem").send({ token });

    expect(second.status).toBe(404);
    expect(second.body.error.code).toBe("PASSWORD_REVEAL_TOKEN_INVALID");
  });

  it("rejects an unknown token", async () => {
    const response = await request(app).post("/password-reveal/redeem").send({ token: "no-such-token" });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("PASSWORD_REVEAL_TOKEN_INVALID");
  });

  it("rejects a missing token with a validation error", async () => {
    const response = await request(app).post("/password-reveal/redeem").send({});

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("POST /password-reveal/regenerate", () => {
  it("is public and returns a fresh, different password each call, still gated by the same session", async () => {
    const user = await createTestUser("regen@example.com");
    const sessionToken = await issueRevealSession(user.id);

    const first = await request(app).post("/password-reveal/regenerate").send({ sessionToken });
    const second = await request(app).post("/password-reveal/regenerate").send({ sessionToken });

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(first.body.data.password).not.toBe(second.body.data.password);

    const raw = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(await verifyPassword(raw.passwordHash, second.body.data.password as string)).toBe(true);
    expect(await verifyPassword(raw.passwordHash, first.body.data.password as string)).toBe(false);
  });

  it("rejects an unknown session token", async () => {
    const response = await request(app).post("/password-reveal/regenerate").send({ sessionToken: "no-such-session" });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("PASSWORD_REVEAL_SESSION_INVALID");
  });

  it("rejects an expired session", async () => {
    const user = await createTestUser("expired-regen@example.com");
    const sessionToken = await issueRevealSession(user.id);
    await prisma.passwordRevealSession.update({
      where: { sessionHash: hashOpaqueToken(sessionToken) },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const response = await request(app).post("/password-reveal/regenerate").send({ sessionToken });

    expect(response.status).toBe(410);
    expect(response.body.error.code).toBe("PASSWORD_REVEAL_SESSION_EXPIRED");
  });

  it("rejects a missing sessionToken with a validation error", async () => {
    const response = await request(app).post("/password-reveal/regenerate").send({});

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });
});
