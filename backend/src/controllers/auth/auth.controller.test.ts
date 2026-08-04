import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../app";
import { AUTH_COOKIE_NAME } from "../../lib/authCookie";
import { hashPassword } from "../../lib/password";
import { prisma } from "../../lib/prisma";
import { resetDatabase } from "../../test/resetDatabase";

// loginRateLimitByIp/ByEmail (middleware/rateLimit.ts) are module-level
// singletons shared by every test in this file (one `app` instance, same
// as mock-bi-api's established supertest pattern). Only 4 of the tests
// below hit /auth/login with a failing (>=400) status, deliberately kept
// under the 5-attempt threshold — see rateLimit.test.ts for the dedicated
// test that actually trips it, in its own isolated file/app.
const app = createApp();

async function createUser(overrides: Partial<{ isActive: boolean; password: string }> = {}) {
  const password = overrides.password ?? "correct-horse-battery-staple";
  const user = await prisma.user.create({
    data: {
      email: "manager@example.com",
      passwordHash: await hashPassword(password),
      fullName: "Test Manager",
      role: "OFFICE_MANAGER",
      isActive: overrides.isActive ?? true,
    },
  });
  return { user, password };
}

function getCookieHeader(response: request.Response): string[] {
  const setCookie: unknown = response.headers["set-cookie"];
  return Array.isArray(setCookie) ? (setCookie as string[]) : [];
}

describe("POST /auth/login", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("logs in with valid credentials, sets an httpOnly cookie, and never returns passwordHash", async () => {
    const { user, password } = await createUser();

    const response = await request(app).post("/auth/login").send({ email: user.email, password });

    expect(response.status).toBe(200);
    expect(response.body.data.user).toEqual({
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      officeId: user.officeId,
    });
    expect(response.body.data.user.passwordHash).toBeUndefined();

    const cookies = getCookieHeader(response);
    expect(cookies.some((c) => c.startsWith(`${AUTH_COOKIE_NAME}=`))).toBe(true);
    expect(cookies.some((c) => c.includes("HttpOnly"))).toBe(true);
  });

  it("rejects a wrong password with a generic message", async () => {
    const { user } = await createUser();

    const response = await request(app).post("/auth/login").send({ email: user.email, password: "wrong" });

    expect(response.status).toBe(401);
    expect(response.body).toMatchObject({
      success: false,
      error: { code: "INVALID_CREDENTIALS" },
    });
  });

  it("rejects an unknown email with the same generic message", async () => {
    const response = await request(app)
      .post("/auth/login")
      .send({ email: "nobody@example.com", password: "whatever" });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("INVALID_CREDENTIALS");
  });

  it("rejects a deactivated account distinctly", async () => {
    const { user, password } = await createUser({ isActive: false });

    const response = await request(app).post("/auth/login").send({ email: user.email, password });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("ACCOUNT_DEACTIVATED");
  });

  it("rejects a malformed request body with a validation error", async () => {
    const response = await request(app).post("/auth/login").send({ email: "not-an-email" });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("POST /auth/logout", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("rejects a request with no session cookie", async () => {
    const response = await request(app).post("/auth/logout");
    expect(response.status).toBe(401);
  });

  it("clears the cookie and records a LOGOUT event for a logged-in user", async () => {
    const { user, password } = await createUser();
    const loginResponse = await request(app).post("/auth/login").send({ email: user.email, password });
    const sessionCookie = getCookieHeader(loginResponse).find((c) => c.startsWith(`${AUTH_COOKIE_NAME}=`));

    const response = await request(app).post("/auth/logout").set("Cookie", sessionCookie ?? "");

    expect(response.status).toBe(200);
    const clearedCookie = getCookieHeader(response).find((c) => c.startsWith(`${AUTH_COOKIE_NAME}=`));
    expect(clearedCookie).toMatch(/Max-Age=0|Expires=Thu, 01 Jan 1970/);

    const logs = await prisma.authActivityLog.findMany({
      where: { emailSnapshot: user.email, eventType: "LOGOUT" },
    });
    expect(logs).toHaveLength(1);
  });
});

describe("GET /auth/me", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("rejects a request with no session cookie", async () => {
    const response = await request(app).get("/auth/me");
    expect(response.status).toBe(401);
  });

  it("returns the current session's user, never passwordHash", async () => {
    const { user, password } = await createUser();
    const loginResponse = await request(app).post("/auth/login").send({ email: user.email, password });
    const sessionCookie = getCookieHeader(loginResponse).find((c) => c.startsWith(`${AUTH_COOKIE_NAME}=`));

    const response = await request(app).get("/auth/me").set("Cookie", sessionCookie ?? "");

    expect(response.status).toBe(200);
    expect(response.body.data.user).toEqual({
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      officeId: user.officeId,
    });
    expect(response.body.data.user.passwordHash).toBeUndefined();
  });

  it("rejects a session whose account was deactivated after login", async () => {
    const { user, password } = await createUser();
    const loginResponse = await request(app).post("/auth/login").send({ email: user.email, password });
    const sessionCookie = getCookieHeader(loginResponse).find((c) => c.startsWith(`${AUTH_COOKIE_NAME}=`));

    await prisma.user.update({ where: { id: user.id }, data: { isActive: false } });

    const response = await request(app).get("/auth/me").set("Cookie", sessionCookie ?? "");
    expect(response.status).toBe(401);
  });
});
