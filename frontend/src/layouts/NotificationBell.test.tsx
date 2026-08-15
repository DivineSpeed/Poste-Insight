import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App as AntdApp } from "antd";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ListNotificationsParams } from "../api/notifications.api";
import { MockEventSource } from "../test/mockEventSource";
import "../i18n";
import { NotificationBell } from "./NotificationBell";

const { listNotifications, markNotificationAsRead, markAllNotificationsAsRead } = vi.hoisted(() => ({
  listNotifications: vi.fn(),
  markNotificationAsRead: vi.fn(),
  markAllNotificationsAsRead: vi.fn(),
}));

vi.mock("../api/notifications.api", () => ({ listNotifications, markNotificationAsRead, markAllNotificationsAsRead }));

function sampleNotification(id: string, overrides: { sourceType?: "ANOMALY" | "PASSWORD_RESET"; isRead?: boolean } = {}) {
  return {
    id,
    sourceType: overrides.sourceType ?? "ANOMALY",
    message: `Message ${id}`,
    isRead: overrides.isRead ?? false,
    createdAt: new Date().toISOString(),
  };
}

const PAGE_1 = {
  notifications: [
    sampleNotification("n-1", { isRead: false }),
    sampleNotification("n-2", { sourceType: "PASSWORD_RESET", isRead: true }),
  ],
  total: 2,
  page: 1,
  pageSize: 10,
  unreadCount: 1,
};

function renderBell() {
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <AntdApp>
        <NotificationBell />
      </AntdApp>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  MockEventSource.instances = [];
  vi.stubGlobal("EventSource", MockEventSource);
  listNotifications.mockReset().mockResolvedValue(PAGE_1);
  markNotificationAsRead.mockReset().mockResolvedValue(PAGE_1.notifications[0]);
  markAllNotificationsAsRead.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("NotificationBell", () => {
  it("shows the unread count on the bell and the notification list once opened", async () => {
    renderBell();
    const user = userEvent.setup();

    expect(await screen.findByText("1")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Notifications" }));

    expect(await screen.findByText(PAGE_1.notifications[0].message)).toBeInTheDocument();
    expect(screen.getByText(PAGE_1.notifications[1].message)).toBeInTheDocument();
  });

  it("marks an unread notification as read when its row is clicked", async () => {
    renderBell();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Notifications" }));
    await user.click(await screen.findByText(PAGE_1.notifications[0].message));

    expect(markNotificationAsRead).toHaveBeenCalledWith("n-1");
  });

  it("doesn't call markAsRead again for an already-read notification", async () => {
    renderBell();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Notifications" }));
    await user.click(await screen.findByText(PAGE_1.notifications[1].message));

    expect(markNotificationAsRead).not.toHaveBeenCalled();
  });

  it("marks every notification as read via the panel header action", async () => {
    renderBell();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Notifications" }));
    await user.click(await screen.findByRole("button", { name: "Tout marquer comme lu" }));

    expect(markAllNotificationsAsRead).toHaveBeenCalled();
  });

  it("refetches the list when a live notification.created event arrives", async () => {
    renderBell();
    await screen.findByText("1");
    listNotifications.mockClear();

    MockEventSource.instances[0].emit("notification.created", sampleNotification("n-3"));

    await vi.waitFor(() => expect(listNotifications).toHaveBeenCalled());
  });

  it("appends the next page on 'Load more' without replacing what's already shown, and hides the button once exhausted", async () => {
    const page1 = { notifications: [sampleNotification("n-1")], total: 3, page: 1, pageSize: 1, unreadCount: 3 };
    const page2 = { notifications: [sampleNotification("n-2")], total: 3, page: 2, pageSize: 1, unreadCount: 3 };
    const page3 = { notifications: [sampleNotification("n-3")], total: 3, page: 3, pageSize: 1, unreadCount: 3 };
    listNotifications.mockImplementation(({ page }: ListNotificationsParams) => {
      if (page === 2) return Promise.resolve(page2);
      if (page === 3) return Promise.resolve(page3);
      return Promise.resolve(page1);
    });

    renderBell();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Notifications" }));
    await screen.findByText(page1.notifications[0].message);

    await user.click(screen.getByRole("button", { name: "Afficher plus" }));
    expect(await screen.findByText(page2.notifications[0].message)).toBeInTheDocument();
    // The first page's row is still there — "Load more" appends, it
    // doesn't replace.
    expect(screen.getByText(page1.notifications[0].message)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Afficher plus" }));
    await screen.findByText(page3.notifications[0].message);

    expect(screen.queryByRole("button", { name: "Afficher plus" })).not.toBeInTheDocument();
  });
});
