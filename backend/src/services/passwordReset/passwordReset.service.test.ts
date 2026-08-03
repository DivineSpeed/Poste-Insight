import { beforeEach, describe, expect, it } from "vitest";
import { hashPassword } from "../../lib/password";
import { prisma } from "../../lib/prisma";
import { resetDatabase } from "../../test/resetDatabase";
import { requestPasswordReset } from "./passwordReset.service";

async function createTestUser(email: string, role: "ADMIN" | "OFFICE_MANAGER" = "OFFICE_MANAGER") {
  return prisma.user.create({
    data: { email, fullName: "Test User", role, passwordHash: await hashPassword("irrelevant") },
  });
}

beforeEach(async () => {
  await resetDatabase();
});

describe("requestPasswordReset", () => {
  it("sets the flag + timestamp and notifies every active Admin", async () => {
    const user = await createTestUser("locked-out@example.com");
    const admin1 = await createTestUser("admin1@example.com", "ADMIN");
    const admin2 = await createTestUser("admin2@example.com", "ADMIN");

    await requestPasswordReset("Locked-Out@Example.com");

    const updated = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(updated.passwordResetRequested).toBe(true);
    expect(updated.passwordResetRequestedAt).not.toBeNull();

    const notifications = await prisma.notification.findMany({
      where: { sourceType: "PASSWORD_RESET", sourceId: user.id },
    });
    expect(notifications.map((n) => n.recipientUserId).sort()).toEqual([admin1.id, admin2.id].sort());
    expect(notifications[0]?.message).toContain(user.fullName);
  });

  it("doesn't notify a deactivated Admin", async () => {
    const user = await createTestUser("locked-out@example.com");
    await prisma.user.create({
      data: {
        email: "inactive-admin@example.com",
        fullName: "Inactive Admin",
        role: "ADMIN",
        isActive: false,
        passwordHash: await hashPassword("irrelevant"),
      },
    });

    await requestPasswordReset(user.email);

    expect(await prisma.notification.findMany()).toHaveLength(0);
  });

  it("is a silent no-op for an unknown email — no error, no state change", async () => {
    await expect(requestPasswordReset("nobody@example.com")).resolves.toBeUndefined();
    expect(await prisma.notification.findMany()).toHaveLength(0);
  });

  it("doesn't throw when there are no Admins at all", async () => {
    const user = await createTestUser("locked-out@example.com");
    await expect(requestPasswordReset(user.email)).resolves.toBeUndefined();
  });
});
