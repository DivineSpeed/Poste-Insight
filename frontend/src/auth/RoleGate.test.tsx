import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import type { SessionUser } from "../api/auth.api";
import { AuthProvider } from "./AuthProvider";
import { RoleGate } from "./RoleGate";

const { getCurrentUser } = vi.hoisted(() => ({ getCurrentUser: vi.fn() }));

vi.mock("../api/auth.api", () => ({
  getCurrentUser,
  login: vi.fn(),
  logout: vi.fn(),
  requestPasswordReset: vi.fn(),
}));

function renderGated(user: SessionUser) {
  getCurrentUser.mockResolvedValue(user);
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/gated"]}>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<div>Home page</div>} />
            <Route
              path="/gated"
              element={
                <RoleGate allow={["ADMIN"]}>
                  <div>Gated content</div>
                </RoleGate>
              }
            />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("RoleGate", () => {
  it("redirects home when the session's role isn't allowed", async () => {
    renderGated({ id: "1", email: "manager@b.com", fullName: "Manager", role: "OFFICE_MANAGER", officeId: "office-1" });

    expect(await screen.findByText("Home page")).toBeInTheDocument();
  });

  it("renders its children when the session's role is allowed", async () => {
    renderGated({ id: "1", email: "admin@b.com", fullName: "Admin", role: "ADMIN", officeId: null });

    expect(await screen.findByText("Gated content")).toBeInTheDocument();
  });
});
