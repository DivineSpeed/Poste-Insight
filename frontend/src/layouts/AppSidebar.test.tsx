import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../auth/AuthProvider";
import "../i18n";
import { AppSidebar } from "./AppSidebar";

const { getCurrentUser } = vi.hoisted(() => ({ getCurrentUser: vi.fn() }));

vi.mock("../api/auth.api", () => ({
  getCurrentUser,
  login: vi.fn(),
  logout: vi.fn(),
  requestPasswordReset: vi.fn(),
}));

function renderSidebar(role: "ADMIN" | "OFFICE_MANAGER") {
  getCurrentUser.mockResolvedValue({
    id: "1",
    email: "a@b.com",
    fullName: "A B",
    role,
    officeId: role === "OFFICE_MANAGER" ? "office-1" : null,
  });
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/"]}>
        <AuthProvider>
          <AppSidebar />
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("AppSidebar", () => {
  it("shows every nav item, including Users, for an Admin", async () => {
    renderSidebar("ADMIN");

    expect(await screen.findByText("Tableau de bord")).toBeInTheDocument();
    expect(screen.getByText("Prévisions")).toBeInTheDocument();
    expect(screen.getByText("Anomalies")).toBeInTheDocument();
    expect(screen.getByText("Utilisateurs")).toBeInTheDocument();
  });

  it("hides the Users nav item for an Office Manager", async () => {
    renderSidebar("OFFICE_MANAGER");

    expect(await screen.findByText("Tableau de bord")).toBeInTheDocument();
    expect(screen.queryByText("Utilisateurs")).not.toBeInTheDocument();
  });
});
