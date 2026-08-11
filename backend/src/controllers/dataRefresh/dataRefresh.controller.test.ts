import type { UserRole } from "@prisma/client";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../app";
import { AUTH_COOKIE_NAME } from "../../lib/authCookie";
import { hashPassword } from "../../lib/password";
import { prisma } from "../../lib/prisma";
import { syncOfficesFromBiApi } from "../../services/office/office.service";
import { resetDatabase } from "../../test/resetDatabase";

// Auth/role gating only — dataRefresh.service.test.ts already covers
// triggerRefresh's own branch logic (BI-unreachable translation, the
// already-in-flight no-op). This file proves the route actually wires up to
// it, same split user.controller.test.ts already draws.
const app = createApp();
const PASSWORD = "correct-horse-battery-staple";

async function createUserInDb(email: string, role: UserRole) {
  return prisma.user.create({
    data: { email, fullName: "Test User", role, passwordHash: await hashPassword(PASSWORD) },
  });
}

async function loginCookie(email: string): Promise<string> {
  const response = await request(app).post("/auth/login").send({ email, password: PASSWORD });
  const setCookie = response.headers["set-cookie"] as unknown as string[] | undefined;
  const cookie = setCookie?.find((c) => c.startsWith(`${AUTH_COOKIE_NAME}=`));
  if (!cookie) {
    throw new Error("login did not set a session cookie");
  }
  return cookie;
}

beforeEach(async () => {
  await resetDatabase();
});

describe("/data-refresh authorization", () => {
  it("rejects an unauthenticated request", async () => {
    const response = await request(app).get("/data-refresh/status");
    expect(response.status).toBe(401);
  });

  it("rejects a non-Admin (Office Manager) request", async () => {
    await createUserInDb("manager@example.com", "OFFICE_MANAGER");
    const cookie = await loginCookie("manager@example.com");

    const response = await request(app).get("/data-refresh/status").set("Cookie", cookie);
    expect(response.status).toBe(403);
  });
});

describe("/data-refresh/status and /data-refresh/trigger", () => {
  it(
    "reports no completed refresh until an Admin triggers one, then reflects it",
    async () => {
      await createUserInDb("admin@example.com", "ADMIN");
      await syncOfficesFromBiApi();
      const cookie = await loginCookie("admin@example.com");

      const beforeResponse = await request(app).get("/data-refresh/status").set("Cookie", cookie);
      expect(beforeResponse.status).toBe(200);
      expect(beforeResponse.body.data.lastCompletedAt).toBeNull();
      expect(beforeResponse.body.data.isRefreshing).toBe(false);

      const triggerResponse = await request(app).post("/data-refresh/trigger").set("Cookie", cookie);
      expect(triggerResponse.status).toBe(200);
      expect(triggerResponse.body.data.lastCompletedAt).not.toBeNull();
      expect(triggerResponse.body.data.isRefreshing).toBe(false);

      const afterResponse = await request(app).get("/data-refresh/status").set("Cookie", cookie);
      expect(afterResponse.body.data.lastCompletedAt).toEqual(triggerResponse.body.data.lastCompletedAt);
    },
    15000,
  );
});
