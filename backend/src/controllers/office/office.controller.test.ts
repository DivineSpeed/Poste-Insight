import type { UserRole } from "@prisma/client";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../app";
import { AUTH_COOKIE_NAME } from "../../lib/authCookie";
import { hashPassword } from "../../lib/password";
import { prisma } from "../../lib/prisma";
import { resetDatabase } from "../../test/resetDatabase";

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

describe("/offices", () => {
  beforeEach(async () => {
    await resetDatabase();
    await prisma.office.createMany({
      data: [
        { id: "office-b", name: "Bureau B", region: "South" },
        { id: "office-a", name: "Bureau A", region: null },
      ],
    });
  });

  it("rejects an unauthenticated request", async () => {
    const response = await request(app).get("/offices");
    expect(response.status).toBe(401);
  });

  it("rejects a non-Admin (Office Manager) request", async () => {
    await createUserInDb("manager@example.com", "OFFICE_MANAGER");
    const cookie = await loginCookie("manager@example.com");

    const response = await request(app).get("/offices").set("Cookie", cookie);
    expect(response.status).toBe(403);
  });

  it("returns every office sorted by name for an Admin", async () => {
    await createUserInDb("admin@example.com", "ADMIN");
    const cookie = await loginCookie("admin@example.com");

    const response = await request(app).get("/offices").set("Cookie", cookie);
    expect(response.status).toBe(200);
    expect(response.body.data.offices.map((o: { id: string }) => o.id)).toEqual(["office-a", "office-b"]);
    expect(response.body.data.offices.find((o: { id: string }) => o.id === "office-a").region).toBeNull();
  });
});
