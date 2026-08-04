import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiClientError } from "../api/http.types";
import "../i18n";
import LoginPage from "./LoginPage";

const { login, requestPasswordReset } = vi.hoisted(() => ({
  login: vi.fn(),
  requestPasswordReset: vi.fn(),
}));

vi.mock("../api/auth.api", () => ({
  login,
  logout: vi.fn(),
  requestPasswordReset,
}));

function renderLoginPage() {
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/login"]}>
        <LoginPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("LoginPage", () => {
  beforeEach(() => {
    login.mockReset();
    requestPasswordReset.mockReset();
  });

  it("shows required-field errors on an empty submit", async () => {
    renderLoginPage();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Se connecter" }));

    // findAllByText resolves on the first non-empty match, not once both
    // fields' independent validateFirst chains have settled — waitFor
    // re-checks the assertion itself until it actually holds, rather than
    // racing on whichever field's async validator resolves first.
    await waitFor(() => {
      expect(screen.getAllByText("Ce champ est requis.")).toHaveLength(2);
    });
    expect(login).not.toHaveBeenCalled();
  });

  it("shows an email-format error for an invalid address", async () => {
    renderLoginPage();
    const user = userEvent.setup();

    await user.type(screen.getByLabelText("Adresse e-mail"), "not-an-email");
    await user.type(screen.getByLabelText("Mot de passe"), "whatever");
    await user.click(screen.getByRole("button", { name: "Se connecter" }));

    expect(await screen.findByText("Adresse e-mail invalide.")).toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();
  });

  it("submits valid credentials", async () => {
    login.mockResolvedValue({ id: "1", email: "a@b.com", fullName: "A B", role: "ADMIN", officeId: null });
    renderLoginPage();
    const user = userEvent.setup();

    await user.type(screen.getByLabelText("Adresse e-mail"), "a@b.com");
    await user.type(screen.getByLabelText("Mot de passe"), "secret123");
    await user.click(screen.getByRole("button", { name: "Se connecter" }));

    await waitFor(() => expect(login).toHaveBeenCalledWith({ email: "a@b.com", password: "secret123" }));
  });

  it("shows the mapped server error message on invalid credentials", async () => {
    login.mockRejectedValue(new ApiClientError("Invalid email or password", "INVALID_CREDENTIALS", 401));
    renderLoginPage();
    const user = userEvent.setup();

    await user.type(screen.getByLabelText("Adresse e-mail"), "a@b.com");
    await user.type(screen.getByLabelText("Mot de passe"), "wrong");
    await user.click(screen.getByRole("button", { name: "Se connecter" }));

    expect(await screen.findByText("E-mail ou mot de passe incorrect.")).toBeInTheDocument();
  });

  it("shows a generic confirmation after requesting a password reset", async () => {
    requestPasswordReset.mockResolvedValue(undefined);
    renderLoginPage();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Mot de passe oublié ?" }));
    await user.type(screen.getByLabelText("Adresse e-mail"), "a@b.com");
    await user.click(screen.getByRole("button", { name: "Envoyer la demande" }));

    expect(
      await screen.findByText("Si un compte existe avec cette adresse, un administrateur a été notifié."),
    ).toBeInTheDocument();
  });
});
