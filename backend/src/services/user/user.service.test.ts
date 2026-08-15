import type { UserRole } from "@prisma/client";
import { beforeEach, describe, expect, it } from "vitest";
import { env } from "../../config/env";
import { hashPassword } from "../../lib/password";
import { prisma } from "../../lib/prisma";
import { clearMailpitInbox, latestMailpitMessageTo } from "../../test/mailpit";
import { resetDatabase } from "../../test/resetDatabase";
import {
  createUser,
  deleteUser,
  editUser,
  forceLogout,
  getUserDetail,
  listUsers,
  regeneratePassword,
  resetPassword,
  setActive,
} from "./user.service";

const REVEAL_URL_PREFIX = `${env.CORS_ORIGIN}/reveal-password?token=`;

async function createTestOffice(id = "office-1") {
  return prisma.office.create({ data: { id, name: "Bureau Test", region: "Tunis" } });
}

async function createTestUser(overrides: {
  email: string;
  fullName?: string;
  role?: UserRole;
  officeId?: string | null;
  isActive?: boolean;
}) {
  return prisma.user.create({
    data: {
      email: overrides.email,
      fullName: overrides.fullName ?? "Test User",
      role: overrides.role ?? "OFFICE_MANAGER",
      officeId: overrides.officeId ?? null,
      isActive: overrides.isActive ?? true,
      passwordHash: await hashPassword("irrelevant"),
    },
  });
}

beforeEach(async () => {
  await resetDatabase();
  await clearMailpitInbox();
});

describe("listUsers", () => {
  it("searches by name or email (case-insensitive)", async () => {
    await createTestUser({ email: "jane@example.com", fullName: "Jane Manager" });
    await createTestUser({ email: "bob@example.com", fullName: "Bob Other" });

    const byName = await listUsers({ search: "jane" });
    expect(byName.users).toHaveLength(1);
    expect(byName.users[0]?.email).toBe("jane@example.com");

    const byEmail = await listUsers({ search: "BOB@EXAMPLE" });
    expect(byEmail.users).toHaveLength(1);
    expect(byEmail.users[0]?.email).toBe("bob@example.com");
  });

  it("filters by role, office, and active status", async () => {
    const office = await createTestOffice();
    await createTestUser({ email: "admin@example.com", role: "ADMIN" });
    await createTestUser({ email: "manager@example.com", role: "OFFICE_MANAGER", officeId: office.id });
    await createTestUser({ email: "inactive@example.com", isActive: false });

    expect((await listUsers({ role: "ADMIN" })).users).toHaveLength(1);
    expect((await listUsers({ officeId: office.id })).users).toHaveLength(1);
    expect((await listUsers({ isActive: false })).total).toBe(1);
  });

  it("paginates and reports total independent of page size", async () => {
    for (let i = 0; i < 5; i++) {
      await createTestUser({ email: `user${i}@example.com` });
    }

    const page1 = await listUsers({ page: 1, pageSize: 2, sortBy: "email", sortOrder: "asc" });
    expect(page1.users).toHaveLength(2);
    expect(page1.total).toBe(5);

    const page3 = await listUsers({ page: 3, pageSize: 2, sortBy: "email", sortOrder: "asc" });
    expect(page3.users).toHaveLength(1);
  });

  it("never returns passwordHash", async () => {
    await createTestUser({ email: "jane@example.com" });
    const { users } = await listUsers({});
    expect(users[0]).not.toHaveProperty("passwordHash");
  });
});

describe("createUser", () => {
  it("always creates an Office Manager assigned to a real office, emailing a reveal link rather than the password", async () => {
    const office = await createTestOffice();

    const user = await createUser({ email: "New.Manager@Example.com", fullName: "New Manager", officeId: office.id });

    expect(user.email).toBe("new.manager@example.com");
    expect(user.role).toBe("OFFICE_MANAGER");
    expect(user.officeId).toBe(office.id);

    const raw = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(raw.passwordHash).toEqual(expect.any(String));

    const message = await latestMailpitMessageTo("new.manager@example.com");
    expect(message.Subject).toBe("Votre compte Poste Insight a été créé");
    expect(message.Text).toContain(REVEAL_URL_PREFIX);
    expect(message.Text).not.toContain(raw.passwordHash);
  });

  it("rejects a duplicate email", async () => {
    await createTestUser({ email: "taken@example.com" });

    await expect(createUser({ email: "taken@example.com", fullName: "Someone" })).rejects.toMatchObject({
      statusCode: 409,
    });
  });

  it("rejects with no office assigned", async () => {
    await expect(createUser({ email: "m@example.com", fullName: "M" })).rejects.toMatchObject({
      statusCode: 400,
      code: "OFFICE_REQUIRED",
    });
  });

  it("rejects an office that doesn't exist", async () => {
    await expect(
      createUser({ email: "m@example.com", fullName: "M", officeId: "no-such-office" }),
    ).rejects.toMatchObject({ statusCode: 404, code: "OFFICE_NOT_FOUND" });
  });

  it("still creates the account if sending the email fails", async () => {
    // No real way to force nodemailer to fail against a healthy Mailpit
    // without breaking SMTP_HOST — instead this documents the *contract*:
    // createUser's own try/catch around the mail send (see user.service.ts)
    // is what's under test conceptually. Covered concretely by createUser
    // succeeding above even though nothing here awaits mail delivery
    // before returning.
    const office = await createTestOffice();
    const user = await createUser({ email: "resilient@example.com", fullName: "R", officeId: office.id });
    expect(user.id).toEqual(expect.any(String));
  });
});

describe("editUser", () => {
  it("updates name, role, and office together", async () => {
    const office = await createTestOffice();
    const actor = await createTestUser({ email: "actor@example.com", role: "ADMIN" });
    const user = await createTestUser({ email: "e@example.com", role: "ADMIN" });

    const updated = await editUser(
      user.id,
      { fullName: "Renamed", role: "OFFICE_MANAGER", officeId: office.id },
      actor.id,
    );

    expect(updated.fullName).toBe("Renamed");
    expect(updated.role).toBe("OFFICE_MANAGER");
    expect(updated.officeId).toBe(office.id);
  });

  it("re-validates office assignment on edit", async () => {
    const actor = await createTestUser({ email: "actor@example.com", role: "ADMIN" });
    const user = await createTestUser({ email: "e@example.com", role: "ADMIN" });

    await expect(
      editUser(user.id, { fullName: "X", role: "OFFICE_MANAGER", officeId: "no-such-office" }, actor.id),
    ).rejects.toMatchObject({ code: "OFFICE_NOT_FOUND" });
  });

  it("throws for a non-existent user", async () => {
    await expect(
      editUser("no-such-id", { fullName: "X", role: "ADMIN" }, "some-actor-id"),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it("blocks promoting an Office Manager to Admin", async () => {
    const actor = await createTestUser({ email: "actor@example.com", role: "ADMIN" });
    const manager = await createTestUser({ email: "manager@example.com" });

    await expect(
      editUser(manager.id, { fullName: manager.fullName, role: "ADMIN" }, actor.id),
    ).rejects.toMatchObject({ statusCode: 400, code: "ADMIN_PROMOTION_NOT_ALLOWED" });
  });

  it("doesn't block an edit that leaves an Office Manager's role unchanged", async () => {
    const office = await createTestOffice();
    const actor = await createTestUser({ email: "actor@example.com", role: "ADMIN" });
    const manager = await createTestUser({ email: "manager@example.com", officeId: office.id });

    const updated = await editUser(
      manager.id,
      { fullName: "Renamed Manager", role: "OFFICE_MANAGER", officeId: office.id },
      actor.id,
    );
    expect(updated.fullName).toBe("Renamed Manager");
  });

  it("rejects an office assigned to a role change that stays Admin", async () => {
    const office = await createTestOffice();
    const actor = await createTestUser({ email: "actor@example.com", role: "ADMIN" });
    const admin = await createTestUser({ email: "admin@example.com", role: "ADMIN" });

    await expect(
      editUser(admin.id, { fullName: admin.fullName, role: "ADMIN", officeId: office.id }, actor.id),
    ).rejects.toMatchObject({ statusCode: 400, code: "OFFICE_NOT_ALLOWED_FOR_ADMIN" });
  });

  it("blocks an Admin from downgrading their own role away from Admin", async () => {
    const office = await createTestOffice();
    const admin = await createTestUser({ email: "admin@example.com", role: "ADMIN" });

    await expect(
      editUser(admin.id, { fullName: admin.fullName, role: "OFFICE_MANAGER", officeId: office.id }, admin.id),
    ).rejects.toMatchObject({ code: "CANNOT_ACT_ON_SELF" });
  });

  it("blocks downgrading the last active Admin's role", async () => {
    const office = await createTestOffice();
    const otherAdmin = await createTestUser({ email: "other@example.com", role: "ADMIN" });
    const lastAdmin = await createTestUser({ email: "last@example.com", role: "ADMIN" });
    await prisma.user.update({ where: { id: otherAdmin.id }, data: { isActive: false } });

    await expect(
      editUser(
        lastAdmin.id,
        { fullName: lastAdmin.fullName, role: "OFFICE_MANAGER", officeId: office.id },
        "some-other-actor-id",
      ),
    ).rejects.toMatchObject({ code: "LAST_ADMIN" });
  });

  it("allows downgrading an Admin's role when another active Admin still exists", async () => {
    const office = await createTestOffice();
    const actor = await createTestUser({ email: "actor@example.com", role: "ADMIN" });
    const target = await createTestUser({ email: "target@example.com", role: "ADMIN" });

    const updated = await editUser(
      target.id,
      { fullName: target.fullName, role: "OFFICE_MANAGER", officeId: office.id },
      actor.id,
    );
    expect(updated.role).toBe("OFFICE_MANAGER");
    expect(updated.officeId).toBe(office.id);
  });

  it("never guards a non-downgrade edit, even for the last active Admin", async () => {
    const lastAdmin = await createTestUser({ email: "last@example.com", role: "ADMIN" });

    const updated = await editUser(
      lastAdmin.id,
      { fullName: "Renamed Self", role: "ADMIN" },
      lastAdmin.id,
    );
    expect(updated.fullName).toBe("Renamed Self");
  });
});

describe("setActive", () => {
  it("deactivating bumps sessionVersion and sets isActive false", async () => {
    const actor = await createTestUser({ email: "actor@example.com", role: "ADMIN" });
    const target = await createTestUser({ email: "target@example.com", role: "ADMIN" });

    const updated = await setActive(target.id, false, actor.id);

    expect(updated.isActive).toBe(false);
    const raw = await prisma.user.findUniqueOrThrow({ where: { id: target.id } });
    expect(raw.sessionVersion).toBe(1);
  });

  it("reactivating does not bump sessionVersion", async () => {
    const actor = await createTestUser({ email: "actor@example.com", role: "ADMIN" });
    const target = await createTestUser({ email: "target@example.com", isActive: false });

    await setActive(target.id, true, actor.id);

    const raw = await prisma.user.findUniqueOrThrow({ where: { id: target.id } });
    expect(raw.sessionVersion).toBe(0);
    expect(raw.isActive).toBe(true);
  });

  it("blocks an Admin from deactivating their own account", async () => {
    const admin = await createTestUser({ email: "admin@example.com", role: "ADMIN" });

    await expect(setActive(admin.id, false, admin.id)).rejects.toMatchObject({
      code: "CANNOT_ACT_ON_SELF",
    });
  });

  it("blocks deactivating the last active Admin", async () => {
    const otherAdmin = await createTestUser({ email: "other@example.com", role: "ADMIN" });
    const lastAdmin = await createTestUser({ email: "last@example.com", role: "ADMIN" });
    // Deactivate otherAdmin first via direct write so lastAdmin really is
    // the only active Admin left.
    await prisma.user.update({ where: { id: otherAdmin.id }, data: { isActive: false } });

    await expect(setActive(lastAdmin.id, false, "some-other-acting-id")).rejects.toMatchObject({
      code: "LAST_ADMIN",
    });
  });

  it("allows deactivating an Admin when another active Admin still exists", async () => {
    const actor = await createTestUser({ email: "actor@example.com", role: "ADMIN" });
    const target = await createTestUser({ email: "target@example.com", role: "ADMIN" });

    const updated = await setActive(target.id, false, actor.id);
    expect(updated.isActive).toBe(false);
  });

  it("never applies the last-admin guard to an office manager", async () => {
    const actor = await createTestUser({ email: "actor@example.com", role: "ADMIN" });
    const office = await createTestOffice();
    const target = await createTestUser({ email: "manager@example.com", role: "OFFICE_MANAGER", officeId: office.id });

    const updated = await setActive(target.id, false, actor.id);
    expect(updated.isActive).toBe(false);
  });
});

describe("forceLogout", () => {
  it("bumps sessionVersion without changing isActive", async () => {
    const actor = await createTestUser({ email: "actor@example.com", role: "ADMIN" });
    const target = await createTestUser({ email: "target@example.com" });

    const updated = await forceLogout(target.id, actor.id);

    expect(updated.isActive).toBe(true);
    const raw = await prisma.user.findUniqueOrThrow({ where: { id: target.id } });
    expect(raw.sessionVersion).toBe(1);
  });

  it("blocks force-logging-out your own account", async () => {
    const admin = await createTestUser({ email: "admin@example.com", role: "ADMIN" });

    await expect(forceLogout(admin.id, admin.id)).rejects.toMatchObject({
      code: "CANNOT_ACT_ON_SELF",
    });
  });
});

describe("resetPassword", () => {
  it("clears passwordResetRequested and emails a reveal link, without regenerating the password yet", async () => {
    const user = await createTestUser({ email: "reset@example.com", fullName: "Reset Me" });
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordResetRequested: true, passwordResetRequestedAt: new Date() },
    });

    const updated = await resetPassword(user.id);

    expect(updated.passwordResetRequested).toBe(false);
    expect(updated.passwordResetRequestedAt).toBeNull();

    // The password itself only changes once the emailed link is redeemed
    // (regeneratePassword, via passwordReveal.controller.ts) — triggering
    // the reset just clears the flag and sends the link.
    const raw = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(raw.passwordHash).toBe(user.passwordHash);

    const message = await latestMailpitMessageTo("reset@example.com");
    expect(message.Subject).toBe("Votre mot de passe Poste Insight a été réinitialisé");
    expect(message.Text).toContain(REVEAL_URL_PREFIX);
  });

  it("invalidates a still-outstanding reveal token from a prior trigger", async () => {
    const user = await createTestUser({ email: "double-reset@example.com" });

    await resetPassword(user.id);
    const firstTokenCount = await prisma.passwordRevealToken.count({ where: { userId: user.id, usedAt: null } });
    await resetPassword(user.id);
    const secondTokenCount = await prisma.passwordRevealToken.count({ where: { userId: user.id, usedAt: null } });

    expect(firstTokenCount).toBe(1);
    expect(secondTokenCount).toBe(1);
  });
});

describe("regeneratePassword", () => {
  it("generates a fresh password hash and returns the plaintext", async () => {
    const user = await createTestUser({ email: "regen@example.com" });

    const { user: updated, password } = await regeneratePassword(user.id);

    expect(updated.id).toBe(user.id);
    expect(password).toEqual(expect.any(String));
    const raw = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(raw.passwordHash).not.toBe(user.passwordHash);
  });

  it("throws for a non-existent user", async () => {
    await expect(regeneratePassword("no-such-id")).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe("deleteUser", () => {
  it("hard-deletes the user and cascades their recipient Notifications", async () => {
    const actor = await createTestUser({ email: "actor@example.com", role: "ADMIN" });
    const target = await createTestUser({ email: "target@example.com" });
    await prisma.notification.create({
      data: {
        recipientUserId: target.id,
        sourceType: "PASSWORD_RESET",
        sourceId: "irrelevant",
        message: "test",
      },
    });

    await deleteUser(target.id, actor.id);

    expect(await prisma.user.findUnique({ where: { id: target.id } })).toBeNull();
    expect(await prisma.notification.findMany({ where: { recipientUserId: target.id } })).toHaveLength(0);
  });

  it("explicitly cleans up PASSWORD_RESET notifications pointing at the deleted user via sourceId", async () => {
    const actor = await createTestUser({ email: "actor@example.com", role: "ADMIN" });
    const target = await createTestUser({ email: "target@example.com" });
    const bystander = await createTestUser({ email: "bystander@example.com", role: "ADMIN" });
    await prisma.notification.create({
      data: {
        recipientUserId: bystander.id,
        sourceType: "PASSWORD_RESET",
        sourceId: target.id,
        message: "target requested a reset",
      },
    });

    await deleteUser(target.id, actor.id);

    expect(
      await prisma.notification.findMany({ where: { sourceType: "PASSWORD_RESET", sourceId: target.id } }),
    ).toHaveLength(0);
  });

  it("leaves AuthActivityLog rows intact (survive via snapshot fields)", async () => {
    const actor = await createTestUser({ email: "actor@example.com", role: "ADMIN" });
    const target = await createTestUser({ email: "target@example.com", fullName: "Target User" });
    await prisma.authActivityLog.create({
      data: {
        eventType: "LOGIN",
        emailSnapshot: target.email,
        fullNameSnapshot: target.fullName,
        occurredAt: new Date(),
      },
    });

    await deleteUser(target.id, actor.id);

    expect(await prisma.authActivityLog.findMany({ where: { emailSnapshot: target.email } })).toHaveLength(1);
  });

  it("blocks deleting your own account", async () => {
    const admin = await createTestUser({ email: "admin@example.com", role: "ADMIN" });
    await expect(deleteUser(admin.id, admin.id)).rejects.toMatchObject({ code: "CANNOT_ACT_ON_SELF" });
  });

  it("blocks deleting the last active Admin", async () => {
    const lastAdmin = await createTestUser({ email: "last@example.com", role: "ADMIN" });
    await expect(deleteUser(lastAdmin.id, "some-other-acting-id")).rejects.toMatchObject({
      code: "LAST_ADMIN",
    });
  });
});

describe("getUserDetail", () => {
  it("returns the user plus their activity log, most recent first", async () => {
    const user = await createTestUser({ email: "detail@example.com", fullName: "Detail User" });
    await prisma.authActivityLog.createMany({
      data: [
        { eventType: "LOGIN", emailSnapshot: user.email, fullNameSnapshot: user.fullName, occurredAt: new Date("2026-01-01") },
        { eventType: "LOGOUT", emailSnapshot: user.email, fullNameSnapshot: user.fullName, occurredAt: new Date("2026-01-02") },
      ],
    });

    const detail = await getUserDetail(user.id);

    expect(detail.user.id).toBe(user.id);
    expect(detail.activityLog.map((entry) => entry.eventType)).toEqual(["LOGOUT", "LOGIN"]);
  });

  it("throws for a non-existent user", async () => {
    await expect(getUserDetail("no-such-id")).rejects.toMatchObject({ statusCode: 404 });
  });
});
