import { beforeEach, describe, expect, it, vi } from "vitest";
import { subscribe } from "../../lib/eventBus";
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

// Recipient resolution and the actual Notification write now live in
// notification.service.ts (module F), reached via the event bus — this
// file only proves requestPasswordReset flips the flag/timestamp and
// publishes the right event, not who ends up notified.
describe("requestPasswordReset", () => {
  it("sets the flag + timestamp and publishes password_reset.requested", async () => {
    const user = await createTestUser("locked-out@example.com");

    const published = vi.fn();
    subscribe("password_reset.requested", published);

    await requestPasswordReset("Locked-Out@Example.com");

    const updated = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(updated.passwordResetRequested).toBe(true);
    expect(updated.passwordResetRequestedAt).not.toBeNull();

    expect(published).toHaveBeenCalledWith({ id: user.id, email: user.email, fullName: user.fullName });
  });

  it("is a silent no-op for an unknown email — no error, no event published", async () => {
    const published = vi.fn();
    subscribe("password_reset.requested", published);

    await expect(requestPasswordReset("nobody@example.com")).resolves.toBeUndefined();

    expect(published).not.toHaveBeenCalled();
  });
});
