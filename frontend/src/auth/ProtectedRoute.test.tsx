import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AuthProvider } from "./AuthProvider";
import { ProtectedRoute } from "./ProtectedRoute";

const { getCurrentUser } = vi.hoisted(() => ({ getCurrentUser: vi.fn() }));

vi.mock("../api/auth.api", () => ({
  getCurrentUser,
  login: vi.fn(),
  logout: vi.fn(),
  requestPasswordReset: vi.fn(),
}));

function renderProtected(initialPath: string) {
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialPath]}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<div>Login page</div>} />
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <div>Protected content</div>
                </ProtectedRoute>
              }
            />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("ProtectedRoute", () => {
  it("redirects to /login when there is no session", async () => {
    getCurrentUser.mockResolvedValue(null);
    renderProtected("/");

    expect(await screen.findByText("Login page")).toBeInTheDocument();
  });

  it("renders its children when a session exists", async () => {
    getCurrentUser.mockResolvedValue({
      id: "1",
      email: "a@b.com",
      fullName: "A B",
      role: "ADMIN",
      officeId: null,
    });
    renderProtected("/");

    expect(await screen.findByText("Protected content")).toBeInTheDocument();
  });
});
