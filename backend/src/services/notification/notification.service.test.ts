import { Prisma } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { subscribe } from "../../lib/eventBus";
import { hashPassword } from "../../lib/password";
import { prisma } from "../../lib/prisma";
import { resetDatabase } from "../../test/resetDatabase";
import {
  handleAnomalyFlagged,
  handlePasswordResetRequested,
  listNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from "./notification.service";

async function createTestOffice(id = "office-1", name = "Bureau Test") {
  return prisma.office.create({ data: { id, name, region: "Tunis" } });
}

async function createTestUser(
  email: string,
  role: "ADMIN" | "OFFICE_MANAGER",
  officeId?: string,
  isActive = true,
) {
  return prisma.user.create({
    data: { email, fullName: "Test User", role, officeId, isActive, passwordHash: await hashPassword("irrelevant") },
  });
}

async function createTestAnomaly(id: string, officeId: string, severity: "LOW" | "MEDIUM" | "HIGH" | null) {
  return prisma.anomaly.create({
    data: {
      id,
      officeId,
      occurredAt: new Date(),
      anomalyScore: new Prisma.Decimal(0.9),
      details: {},
      severity,
      analysisStatus: "COMPLETED",
    },
  });
}

beforeEach(async () => {
  await resetDatabase();
});

describe("handleAnomalyFlagged", () => {
  it("creates a Notification for the office's manager(s) and every active Admin, on HIGH severity", async () => {
    const office = await createTestOffice("bureau-001");
    const manager = await createTestUser("manager@example.com", "OFFICE_MANAGER", office.id);
    const admin = await createTestUser("admin@example.com", "ADMIN");
    const anomaly = await createTestAnomaly("anm-1", office.id, "HIGH");

    await handleAnomalyFlagged(anomaly);

    const notifications = await prisma.notification.findMany({ where: { sourceType: "ANOMALY", sourceId: anomaly.id } });
    expect(notifications.map((n) => n.recipientUserId).sort()).toEqual([admin.id, manager.id].sort());
    expect(notifications[0]?.message).toContain(office.name);
  });

  it("does nothing for LOW severity or a not-yet-analyzed (null severity) anomaly", async () => {
    const office = await createTestOffice("bureau-001");
    await createTestUser("admin@example.com", "ADMIN");
    const low = await createTestAnomaly("anm-low", office.id, "LOW");
    const pending = await createTestAnomaly("anm-pending", office.id, null);

    await handleAnomalyFlagged(low);
    await handleAnomalyFlagged(pending);

    expect(await prisma.notification.findMany()).toHaveLength(0);
  });

  it("doesn't notify another office's manager or a deactivated Admin", async () => {
    const office = await createTestOffice("bureau-001");
    const otherOffice = await createTestOffice("bureau-002", "Other Bureau");
    await createTestUser("other-manager@example.com", "OFFICE_MANAGER", otherOffice.id);
    await createTestUser("inactive-admin@example.com", "ADMIN", undefined, false);
    const anomaly = await createTestAnomaly("anm-1", office.id, "MEDIUM");

    await handleAnomalyFlagged(anomaly);

    expect(await prisma.notification.findMany()).toHaveLength(0);
  });

  it("publishes notification.created for each row it persists", async () => {
    const office = await createTestOffice("bureau-001");
    const admin = await createTestUser("admin@example.com", "ADMIN");
    const anomaly = await createTestAnomaly("anm-1", office.id, "HIGH");

    const published = vi.fn();
    subscribe("notification.created", published);

    await handleAnomalyFlagged(anomaly);

    expect(published).toHaveBeenCalledWith(expect.objectContaining({ recipientUserId: admin.id, sourceType: "ANOMALY" }));
  });
});

describe("handlePasswordResetRequested", () => {
  it("notifies every active Admin, not a deactivated one", async () => {
    const admin = await createTestUser("admin@example.com", "ADMIN");
    await createTestUser("inactive-admin@example.com", "ADMIN", undefined, false);

    await handlePasswordResetRequested({ id: "user-1", email: "locked-out@example.com", fullName: "Locked Out" });

    const notifications = await prisma.notification.findMany({ where: { sourceType: "PASSWORD_RESET", sourceId: "user-1" } });
    expect(notifications.map((n) => n.recipientUserId)).toEqual([admin.id]);
    expect(notifications[0]?.message).toContain("Locked Out");
  });

  it("doesn't throw when there are no Admins at all", async () => {
    await expect(
      handlePasswordResetRequested({ id: "user-1", email: "a@example.com", fullName: "A" }),
    ).resolves.toBeUndefined();
  });
});

describe("listNotifications", () => {
  it("scopes to the recipient, orders most-recent-first, and reports unreadCount", async () => {
    const office = await createTestOffice();
    const recipient = await createTestUser("recipient@example.com", "ADMIN");
    const other = await createTestUser("other@example.com", "ADMIN");
    await prisma.notification.create({
      data: { recipientUserId: other.id, sourceType: "PASSWORD_RESET", sourceId: "x", message: "not mine" },
    });
    const older = await prisma.notification.create({
      data: { recipientUserId: recipient.id, sourceType: "PASSWORD_RESET", sourceId: "x", message: "older", isRead: true },
    });
    await new Promise((resolve) => setTimeout(resolve, 5));
    const newer = await prisma.notification.create({
      data: { recipientUserId: recipient.id, sourceType: "ANOMALY", sourceId: office.id, message: "newer" },
    });

    const result = await listNotifications(recipient.id, {});

    expect(result.notifications.map((n) => n.id)).toEqual([newer.id, older.id]);
    expect(result.total).toBe(2);
    expect(result.unreadCount).toBe(1);
  });
});

describe("markNotificationAsRead", () => {
  it("marks the recipient's own notification as read", async () => {
    const recipient = await createTestUser("recipient@example.com", "ADMIN");
    const notification = await prisma.notification.create({
      data: { recipientUserId: recipient.id, sourceType: "PASSWORD_RESET", sourceId: "x", message: "m" },
    });

    const updated = await markNotificationAsRead(notification.id, recipient.id);

    expect(updated.isRead).toBe(true);
  });

  it("throws NOTIFICATION_NOT_FOUND for a non-existent id", async () => {
    const recipient = await createTestUser("recipient@example.com", "ADMIN");
    await expect(markNotificationAsRead("does-not-exist", recipient.id)).rejects.toMatchObject({
      code: "NOTIFICATION_NOT_FOUND",
    });
  });

  it("throws NOTIFICATION_NOT_FOUND rather than leaking another user's notification", async () => {
    const recipient = await createTestUser("recipient@example.com", "ADMIN");
    const other = await createTestUser("other@example.com", "ADMIN");
    const notification = await prisma.notification.create({
      data: { recipientUserId: other.id, sourceType: "PASSWORD_RESET", sourceId: "x", message: "m" },
    });

    await expect(markNotificationAsRead(notification.id, recipient.id)).rejects.toMatchObject({
      code: "NOTIFICATION_NOT_FOUND",
    });
  });
});

describe("markAllNotificationsAsRead", () => {
  it("marks only the recipient's own unread notifications as read", async () => {
    const recipient = await createTestUser("recipient@example.com", "ADMIN");
    const other = await createTestUser("other@example.com", "ADMIN");
    const mine = await prisma.notification.create({
      data: { recipientUserId: recipient.id, sourceType: "PASSWORD_RESET", sourceId: "x", message: "m" },
    });
    const theirs = await prisma.notification.create({
      data: { recipientUserId: other.id, sourceType: "PASSWORD_RESET", sourceId: "x", message: "m" },
    });

    await markAllNotificationsAsRead(recipient.id);

    expect((await prisma.notification.findUniqueOrThrow({ where: { id: mine.id } })).isRead).toBe(true);
    expect((await prisma.notification.findUniqueOrThrow({ where: { id: theirs.id } })).isRead).toBe(false);
  });
});
