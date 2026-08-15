import type { Request, Response } from "express";
import { subscribe } from "../../lib/eventBus";
import { openSseConnection } from "../../lib/sse";
import { requireUser } from "../../lib/requireUser";
import * as notificationService from "../../services/notification/notification.service";
import { listNotificationsQuerySchema } from "./notification.controller.schemas";

export async function list(req: Request, res: Response): Promise<void> {
  const user = requireUser(req);
  const query = listNotificationsQuerySchema.parse(req.query);
  const result = await notificationService.listNotifications(user.id, query);
  res.json({ success: true, data: result });
}

export async function markAsRead(req: Request, res: Response): Promise<void> {
  const user = requireUser(req);
  const notification = await notificationService.markNotificationAsRead(req.params.id, user.id);
  res.json({ success: true, data: { notification } });
}

export async function readAll(req: Request, res: Response): Promise<void> {
  const user = requireUser(req);
  await notificationService.markAllNotificationsAsRead(user.id);
  res.json({ success: true, data: null });
}

// module F: the bell's live-push endpoint — subscribes this one connection
// to notification.created (published only once a Notification row is
// actually persisted, i.e. already past the anomaly.flagged severity gate
// or a password_reset.requested event) and forwards only the events
// addressed to the connected user. Same shape as anomaly.controller.ts's
// stream.
export function stream(req: Request, res: Response): void {
  const user = requireUser(req);

  const connection = openSseConnection(res);
  const unsubscribe = subscribe("notification.created", (notification) => {
    if (notification.recipientUserId !== user.id) {
      return;
    }
    connection.send("notification.created", notification);
  });

  req.on("close", () => {
    unsubscribe();
    connection.close();
  });
}
