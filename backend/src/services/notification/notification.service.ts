import type { Anomaly, Notification, NotificationSourceType } from "@prisma/client";
import { ERROR_CODES } from "../../lib/errorCodes";
import { AppError } from "../../lib/errors";
import { publish, subscribe, type PasswordResetRequestedPayload } from "../../lib/eventBus";
import { logger } from "../../lib/logger";
import { type PaginationParams, resolvePagination } from "../../lib/pagination";
import { prisma } from "../../lib/prisma";

const ANOMALY_SEVERITY_LABELS = {
  MEDIUM: "Moyenne",
  HIGH: "Élevée",
} as const;

async function createNotification(input: {
  recipientUserId: string;
  sourceType: NotificationSourceType;
  sourceId: string;
  message: string;
}): Promise<void> {
  const notification = await prisma.notification.create({ data: input });
  publish("notification.created", notification);
}

// module F/E: anomaly.flagged fires for every completed analysis, any
// severity (module E's own live Anomaly Alerts list needs that) — but only
// Medium/High actually creates a Notification ("Low severity still appears
// in the list, it just never becomes a Notification"). Recipients: that
// office's manager(s) + every active Admin. Exported (not called only via
// registerNotificationSubscribers below) so notification.service.test.ts
// can await it directly — publish() fires its subscribers synchronously
// but doesn't wait for their async body, so asserting DB state right after
// a bare publish() call would race the write.
export async function handleAnomalyFlagged(anomaly: Anomaly): Promise<void> {
  const severity = anomaly.severity;
  if (severity !== "MEDIUM" && severity !== "HIGH") {
    return;
  }

  const office = await prisma.office.findUnique({ where: { id: anomaly.officeId } });
  const officeName = office?.name ?? anomaly.officeId;
  const message = `Anomalie de sévérité ${ANOMALY_SEVERITY_LABELS[severity]} signalée — ${officeName}`;

  const recipients = await prisma.user.findMany({
    where: {
      isActive: true,
      OR: [{ role: "ADMIN" }, { role: "OFFICE_MANAGER", officeId: anomaly.officeId }],
    },
  });

  await Promise.all(
    recipients.map((recipient) =>
      createNotification({ recipientUserId: recipient.id, sourceType: "ANOMALY", sourceId: anomaly.id, message }),
    ),
  );
}

// module B: password_reset.requested always creates a Notification — no
// severity-style gate, unlike anomaly.flagged. Recipients: every active
// Admin. Exported for the same directly-awaitable-in-tests reason as
// handleAnomalyFlagged above.
export async function handlePasswordResetRequested(payload: PasswordResetRequestedPayload): Promise<void> {
  const message = `${payload.fullName} (${payload.email}) a demandé une réinitialisation de mot de passe`;

  const admins = await prisma.user.findMany({ where: { role: "ADMIN", isActive: true } });

  await Promise.all(
    admins.map((admin) =>
      createNotification({ recipientUserId: admin.id, sourceType: "PASSWORD_RESET", sourceId: payload.id, message }),
    ),
  );
}

// Registered once at backend startup (index.ts) — the first permanent
// (never-unsubscribed) event-bus subscriber in this codebase; every other
// subscribe() call is per-SSE-connection and unsubscribes on disconnect.
// Each handler catches its own failure so one bad event never takes the
// other subscription down with it.
export function registerNotificationSubscribers(): void {
  subscribe("anomaly.flagged", (anomaly) => {
    handleAnomalyFlagged(anomaly).catch((error: unknown) => {
      logger.error({ err: error, anomalyId: anomaly.id }, "Failed to create notification for anomaly.flagged");
    });
  });

  subscribe("password_reset.requested", (payload) => {
    handlePasswordResetRequested(payload).catch((error: unknown) => {
      logger.error({ err: error, userId: payload.id }, "Failed to create notification for password_reset.requested");
    });
  });
}

export async function listNotifications(
  recipientUserId: string,
  pagination: PaginationParams,
): Promise<{ notifications: Notification[]; total: number; page: number; pageSize: number; unreadCount: number }> {
  const { skip, take, page, pageSize } = resolvePagination(pagination);

  const [notifications, total, unreadCount] = await Promise.all([
    prisma.notification.findMany({ where: { recipientUserId }, orderBy: { createdAt: "desc" }, skip, take }),
    prisma.notification.count({ where: { recipientUserId } }),
    prisma.notification.count({ where: { recipientUserId, isRead: false } }),
  ]);

  return { notifications, total, page, pageSize, unreadCount };
}

// Ownership isn't leaked — a notification that exists but belongs to
// another user 404s the same as one that doesn't exist at all, since a
// Notification is a private inbox item, not something another user's
// existence-check should be able to probe for.
export async function markNotificationAsRead(id: string, recipientUserId: string): Promise<Notification> {
  const notification = await prisma.notification.findUnique({ where: { id } });
  if (!notification || notification.recipientUserId !== recipientUserId) {
    throw new AppError(404, ERROR_CODES.NOTIFICATION_NOT_FOUND, "Notification not found");
  }

  return prisma.notification.update({ where: { id }, data: { isRead: true } });
}

export async function markAllNotificationsAsRead(recipientUserId: string): Promise<void> {
  await prisma.notification.updateMany({ where: { recipientUserId, isRead: false }, data: { isRead: true } });
}
