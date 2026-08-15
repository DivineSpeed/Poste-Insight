import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../auth/AuthProvider";
import { MockEventSource } from "../test/mockEventSource";
import "../i18n";
import { AppTopbar } from "./AppTopbar";

const { getCurrentUser, logout, listNotifications } = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  logout: vi.fn(),
  listNotifications: vi.fn(),
}));

vi.mock("../api/auth.api", () => ({
  getCurrentUser,
  login: vi.fn(),
  logout,
  requestPasswordReset: vi.fn(),
}));

// The bell (rendered inside AppTopbar since Phase 7) fetches its own list
// on mount and opens a live SSE connection — both need a mock here too,
// same as any other test rendering a page/layout that includes it.
vi.mock("../api/notifications.api", () => ({
  listNotifications,
  markNotificationAsRead: vi.fn(),
  markAllNotificationsAsRead: vi.fn(),
}));

function renderTopbar(initialPath: string) {
  getCurrentUser.mockResolvedValue({
    id: "1",
    email: "admin@example.com",
    fullName: "Jane Admin",
    role: "ADMIN",
    officeId: null,
  });
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialPath]}>
        <AuthProvider>
          <AppTopbar />
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  MockEventSource.instances = [];
  vi.stubGlobal("EventSource", MockEventSource);
  listNotifications.mockReset().mockResolvedValue({ notifications: [], total: 0, page: 1, pageSize: 10, unreadCount: 0 });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("AppTopbar", () => {
  it("shows the current page's title (looked up from NAV_ITEMS) and the signed-in user's name/role on the avatar", async () => {
    renderTopbar("/users");

    expect(await screen.findByText("Utilisateurs")).toBeInTheDocument();
    // Name/role are no longer always-visible text — they're the avatar
    // trigger's accessible name (also its hover Tooltip content), not a
    // separate visible span (see AppTopbar.tsx's "takes too much space" fix).
    expect(await screen.findByRole("button", { name: "Jane Admin — Administrateur" })).toBeInTheDocument();
  });

  it("logs out after opening the account panel and confirming", async () => {
    logout.mockResolvedValue(undefined);
    renderTopbar("/");
    const user = userEvent.setup();

    await screen.findByText("Tableau de bord");
    await user.click(await screen.findByRole("button", { name: "Jane Admin — Administrateur" }));
    // Icon+text AntD buttons concatenate the icon's own aria-label with the
    // visible text ("logout Se déconnecter", not just "Se déconnecter") —
    // conventions.md's own documented gotcha, needs a substring matcher.
    await user.click(await screen.findByRole("button", { name: /Se déconnecter/ }));
    await user.click(await screen.findByRole("button", { name: "OK" }));

    expect(logout).toHaveBeenCalled();
  });
});
