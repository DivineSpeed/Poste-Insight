import { beforeEach, describe, expect, it } from "vitest";
import { AppError } from "../../lib/errors";
import { hashPassword } from "../../lib/password";
import { prisma } from "../../lib/prisma";
import { resetDatabase } from "../../test/resetDatabase";
import { authenticate, recordLogout } from "./auth.service";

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

describe("authenticate", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("returns a token and the user's public fields on success, and records LOGIN", async () => {
    const { user, password } = await createUser();

    const result = await authenticate(user.email, password);

    expect(result.token).toEqual(expect.any(String));
    expect(result.user).toEqual({
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      officeId: user.officeId,
    });

    const logs = await prisma.authActivityLog.findMany({ where: { emailSnapshot: user.email } });
    expect(logs).toHaveLength(1);
    expect(logs[0]?.eventType).toBe("LOGIN");
    expect(logs[0]?.fullNameSnapshot).toBe(user.fullName);
  });

  it("rejects a wrong password and records FAILED_LOGIN", async () => {
    const { user } = await createUser();

    await expect(authenticate(user.email, "wrong-password")).rejects.toThrow(AppError);

    const logs = await prisma.authActivityLog.findMany({ where: { emailSnapshot: user.email } });
    expect(logs).toHaveLength(1);
    expect(logs[0]?.eventType).toBe("FAILED_LOGIN");
  });

  it("rejects an unknown email without writing any activity log", async () => {
    await expect(authenticate("nobody@example.com", "whatever")).rejects.toThrow(AppError);

    expect(await prisma.authActivityLog.findMany()).toHaveLength(0);
  });

  it("rejects a deactivated account with the correct password, and doesn't log it", async () => {
    const { user, password } = await createUser({ isActive: false });

    await expect(authenticate(user.email, password)).rejects.toMatchObject({ statusCode: 403 });

    expect(await prisma.authActivityLog.findMany()).toHaveLength(0);
  });
});

describe("recordLogout", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("records a LOGOUT event", async () => {
    const { user } = await createUser();

    await recordLogout(user);

    const logs = await prisma.authActivityLog.findMany({ where: { emailSnapshot: user.email } });
    expect(logs).toHaveLength(1);
    expect(logs[0]?.eventType).toBe("LOGOUT");
  });
});
