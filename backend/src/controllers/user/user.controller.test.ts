import type { UserRole } from "@prisma/client";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../app";
import { AUTH_COOKIE_NAME } from "../../lib/authCookie";
import { hashPassword } from "../../lib/password";
import { prisma } from "../../lib/prisma";
import { resetDatabase } from "../../test/resetDatabase";

// Deep branch coverage (office validation, self/last-admin guards,
// sessionVersion bumps, Notification cleanup, ...) already lives in
// user.service.test.ts — this file is about proving routes/middleware
// actually wire up to that logic: auth/role gating, and one full
// create-through-delete lifecycle through real HTTP requests.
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

describe("/users authorization", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("rejects an unauthenticated request", async () => {
    const response = await request(app).get("/users");
    expect(response.status).toBe(401);
  });

  it("rejects a non-Admin (Office Manager) request", async () => {
    await createUserInDb("manager@example.com", "OFFICE_MANAGER");
    const cookie = await loginCookie("manager@example.com");

    const response = await request(app).get("/users").set("Cookie", cookie);
    expect(response.status).toBe(403);
  });

  it("allows an Admin request", async () => {
    await createUserInDb("admin@example.com", "ADMIN");
    const cookie = await loginCookie("admin@example.com");

    const response = await request(app).get("/users").set("Cookie", cookie);
    expect(response.status).toBe(200);
  });
});

describe("user management lifecycle (Admin)", () => {
  let adminCookie: string;

  beforeEach(async () => {
    await resetDatabase();
    await createUserInDb("admin@example.com", "ADMIN");
    adminCookie = await loginCookie("admin@example.com");
    await prisma.office.create({ data: { id: "office-1", name: "Bureau Test", region: "Tunis" } });
  });

  it("creates, views, edits, deactivates/reactivates, force-logs-out, resets password, and deletes a user", async () => {
    const createResponse = await request(app)
      .post("/users")
      .set("Cookie", adminCookie)
      .send({ email: "lifecycle@example.com", fullName: "Lifecycle User", officeId: "office-1" });
    expect(createResponse.status).toBe(201);
    expect(createResponse.body.data.user.role).toBe("OFFICE_MANAGER");
    const userId = createResponse.body.data.user.id as string;

    const detailResponse = await request(app).get(`/users/${userId}`).set("Cookie", adminCookie);
    expect(detailResponse.status).toBe(200);
    expect(detailResponse.body.data.user.email).toBe("lifecycle@example.com");

    const editResponse = await request(app)
      .patch(`/users/${userId}`)
      .set("Cookie", adminCookie)
      .send({ fullName: "Renamed User", role: "OFFICE_MANAGER", officeId: "office-1" });
    expect(editResponse.status).toBe(200);
    expect(editResponse.body.data.user.fullName).toBe("Renamed User");

    const deactivateResponse = await request(app)
      .patch(`/users/${userId}/active`)
      .set("Cookie", adminCookie)
      .send({ isActive: false });
    expect(deactivateResponse.status).toBe(200);
    expect(deactivateResponse.body.data.user.isActive).toBe(false);

    const reactivateResponse = await request(app)
      .patch(`/users/${userId}/active`)
      .set("Cookie", adminCookie)
      .send({ isActive: true });
    expect(reactivateResponse.status).toBe(200);
    expect(reactivateResponse.body.data.user.isActive).toBe(true);

    const forceLogoutResponse = await request(app)
      .post(`/users/${userId}/force-logout`)
      .set("Cookie", adminCookie);
    expect(forceLogoutResponse.status).toBe(200);

    const resetPasswordResponse = await request(app)
      .post(`/users/${userId}/reset-password`)
      .set("Cookie", adminCookie);
    expect(resetPasswordResponse.status).toBe(200);

    const deleteResponse = await request(app).delete(`/users/${userId}`).set("Cookie", adminCookie);
    expect(deleteResponse.status).toBe(200);

    const afterDelete = await request(app).get(`/users/${userId}`).set("Cookie", adminCookie);
    expect(afterDelete.status).toBe(404);
  });

  it("blocks the Admin from deleting their own account via the route", async () => {
    const listResponse = await request(app).get("/users").set("Cookie", adminCookie);
    const self = (listResponse.body.data.users as Array<{ id: string; email: string }>).find(
      (u) => u.email === "admin@example.com",
    );

    const response = await request(app).delete(`/users/${self?.id}`).set("Cookie", adminCookie);
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("CANNOT_ACT_ON_SELF");
  });

  it("ignores a role field sent in the create request body — always creates an Office Manager", async () => {
    const response = await request(app)
      .post("/users")
      .set("Cookie", adminCookie)
      .send({ email: "sneaky@example.com", fullName: "Sneaky", officeId: "office-1", role: "ADMIN" });

    expect(response.status).toBe(201);
    expect(response.body.data.user.role).toBe("OFFICE_MANAGER");
  });

  it("rejects promoting an Office Manager to Admin via the edit route", async () => {
    const managerResponse = await request(app)
      .post("/users")
      .set("Cookie", adminCookie)
      .send({ email: "manager@example.com", fullName: "Manager", officeId: "office-1" });
    const managerId = managerResponse.body.data.user.id as string;

    const response = await request(app)
      .patch(`/users/${managerId}`)
      .set("Cookie", adminCookie)
      .send({ fullName: "Manager", role: "ADMIN" });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("ADMIN_PROMOTION_NOT_ALLOWED");
  });
});
