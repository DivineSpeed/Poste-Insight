// Needed here even though app.ts also imports it — Vitest gives each test
// file its own isolated module registry, so this file's own bare
// express() instance (deliberately not going through createApp()) doesn't
// inherit app.ts's patch unless it's imported here too.
import "express-async-errors";
import cookieParser from "cookie-parser";
import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { AUTH_COOKIE_NAME } from "../lib/authCookie";
import { issueToken } from "../lib/jwt";
import { hashPassword } from "../lib/password";
import { prisma } from "../lib/prisma";
import { resetDatabase } from "../test/resetDatabase";
import { errorHandler } from "./errorHandler";
import { requireAuth } from "./requireAuth";

function buildTestApp() {
  const app = express();
  app.use(cookieParser());
  app.get("/protected", requireAuth, (req, res) => {
    res.json({ success: true, data: { userId: req.user?.id } });
  });
  app.use(errorHandler);
  return app;
}

async function createTestUser(overrides: Partial<{ isActive: boolean; sessionVersion: number }> = {}) {
  return prisma.user.create({
    data: {
      email: "manager@example.com",
      passwordHash: await hashPassword("irrelevant"),
      fullName: "Test Manager",
      role: "OFFICE_MANAGER",
      isActive: overrides.isActive ?? true,
      sessionVersion: overrides.sessionVersion ?? 0,
    },
  });
}

describe("requireAuth", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("attaches req.user for a valid token matching the user's current sessionVersion", async () => {
    const user = await createTestUser();
    const token = issueToken({ sub: user.id, role: user.role, sv: user.sessionVersion });

    const response = await request(buildTestApp())
      .get("/protected")
      .set("Cookie", `${AUTH_COOKIE_NAME}=${token}`);

    expect(response.status).toBe(200);
    expect(response.body.data.userId).toBe(user.id);
  });

  it("rejects a request with no cookie", async () => {
    const response = await request(buildTestApp()).get("/protected");
    expect(response.status).toBe(401);
  });

  it("rejects a tampered/malformed token", async () => {
    const response = await request(buildTestApp())
      .get("/protected")
      .set("Cookie", `${AUTH_COOKIE_NAME}=not-a-real-token`);
    expect(response.status).toBe(401);
  });

  it("rejects a token for a user that no longer exists", async () => {
    const token = issueToken({ sub: "nonexistent-id", role: "ADMIN", sv: 0 });

    const response = await request(buildTestApp())
      .get("/protected")
      .set("Cookie", `${AUTH_COOKIE_NAME}=${token}`);

    expect(response.status).toBe(401);
  });

  it("rejects a token for a deactivated user", async () => {
    const user = await createTestUser({ isActive: false });
    const token = issueToken({ sub: user.id, role: user.role, sv: user.sessionVersion });

    const response = await request(buildTestApp())
      .get("/protected")
      .set("Cookie", `${AUTH_COOKIE_NAME}=${token}`);

    expect(response.status).toBe(401);
  });

  // The core property modules.md module A calls out explicitly: bumping
  // sessionVersion (deactivation, force-logout) invalidates an
  // already-issued token immediately, not just future logins.
  it("rejects a token whose sessionVersion no longer matches the user's current one", async () => {
    const user = await createTestUser();
    const token = issueToken({ sub: user.id, role: user.role, sv: user.sessionVersion });

    await prisma.user.update({ where: { id: user.id }, data: { sessionVersion: { increment: 1 } } });

    const response = await request(buildTestApp())
      .get("/protected")
      .set("Cookie", `${AUTH_COOKIE_NAME}=${token}`);

    expect(response.status).toBe(401);
  });
});
