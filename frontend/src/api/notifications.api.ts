import type { NotificationSourceType } from "./enums.generated";
import { NOTIFICATIONS_ROUTES } from "./notifications.api.constants";
import { apiRequest } from "./http";

// Trimmed relative to the backend's actual Notification row — recipientUserId
// is always "me" (never rendered) and sourceId has no consumer yet in this
// informational-only pass (see conventions.md's Ant Design form conventions
// section's precedent for other API boundary types this app trims to what's
// actually used).
export interface NotificationItem {
  id: string;
  sourceType: NotificationSourceType;
  message: string;
  isRead: boolean;
  createdAt: string;
}

// A `type`, not `interface` — apiRequest's `query` option needs the implicit
// index-signature compatibility only a `type` alias gets, same reasoning
// ListAnomaliesParams/ListUsersParams already document.
export type ListNotificationsParams = {
  page?: number;
  pageSize?: number;
};

export interface ListNotificationsResult {
  notifications: NotificationItem[];
  total: number;
  page: number;
  pageSize: number;
  unreadCount: number;
}

export async function listNotifications(params: ListNotificationsParams): Promise<ListNotificationsResult> {
  return apiRequest<ListNotificationsResult>(NOTIFICATIONS_ROUTES.LIST, { query: params });
}

export async function markNotificationAsRead(id: string): Promise<NotificationItem> {
  const { notification } = await apiRequest<{ notification: NotificationItem }>(NOTIFICATIONS_ROUTES.MARK_AS_READ(id), {
    method: "PATCH",
  });
  return notification;
}

export async function markAllNotificationsAsRead(): Promise<void> {
  await apiRequest<null>(NOTIFICATIONS_ROUTES.READ_ALL, { method: "POST" });
}
