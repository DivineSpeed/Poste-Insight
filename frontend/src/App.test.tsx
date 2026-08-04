import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import App from "./App";
import "./i18n";

// Top-level smoke test: proves the actual App -> AuthProvider -> AppRoutes
// -> ProtectedRoute -> LoginPage wiring works end to end, not just each
// piece in isolation (those get their own dedicated tests). Mocks
// api/auth.api directly (frontend tests don't need a real backend running
// — see conventions.md's Testing section).
vi.mock("./api/auth.api", () => ({
  getCurrentUser: vi.fn().mockResolvedValue(null),
  login: vi.fn(),
  logout: vi.fn(),
  requestPasswordReset: vi.fn(),
}));

describe("App", () => {
  it("shows the login page when no session is active", async () => {
    const queryClient = new QueryClient();

    render(
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>,
    );

    expect(await screen.findByText("Connexion")).toBeInTheDocument();
  });
});
