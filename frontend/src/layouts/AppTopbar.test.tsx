import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../auth/AuthProvider";
import "../i18n";
import { AppTopbar } from "./AppTopbar";

const { getCurrentUser, logout } = vi.hoisted(() => ({ getCurrentUser: vi.fn(), logout: vi.fn() }));

vi.mock("../api/auth.api", () => ({
  getCurrentUser,
  login: vi.fn(),
  logout,
  requestPasswordReset: vi.fn(),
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
