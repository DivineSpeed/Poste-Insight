import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../app";
import { hashPassword } from "../../lib/password";
import { prisma } from "../../lib/prisma";
import { resetDatabase } from "../../test/resetDatabase";

const app = createApp();

describe("POST /auth/request-password-reset", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("is public — works with no auth cookie", async () => {
    const response = await request(app)
      .post("/auth/request-password-reset")
      .send({ email: "nobody@example.com" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true, data: null });
  });

  it("sets the flag on a real account", async () => {
    const user = await prisma.user.create({
      data: {
        email: "locked-out@example.com",
        fullName: "Locked Out",
        role: "OFFICE_MANAGER",
        passwordHash: await hashPassword("irrelevant"),
      },
    });

    await request(app).post("/auth/request-password-reset").send({ email: user.email });

    const updated = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(updated.passwordResetRequested).toBe(true);
  });

  it("rejects a malformed email with a validation error", async () => {
    const response = await request(app)
      .post("/auth/request-password-reset")
      .send({ email: "not-an-email" });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });
});
