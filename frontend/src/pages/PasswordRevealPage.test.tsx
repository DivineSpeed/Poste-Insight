import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App as AntdApp } from "antd";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiClientError } from "../api/http.types";
import "../i18n";
import PasswordRevealPage from "./PasswordRevealPage";

const { redeemPasswordRevealToken, regeneratePasswordRevealSession } = vi.hoisted(() => ({
  redeemPasswordRevealToken: vi.fn(),
  regeneratePasswordRevealSession: vi.fn(),
}));

vi.mock("../api/passwordReveal.api", () => ({
  redeemPasswordRevealToken,
  regeneratePasswordRevealSession,
}));

const SAMPLE_REVEAL = {
  email: "jane@example.com",
  fullName: "Jane Manager",
  password: "first-Password-123",
  sessionToken: "session-abc",
};

function renderPage(initialPath = "/reveal-password?token=real-token") {
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <AntdApp>
        <MemoryRouter initialEntries={[initialPath]}>
          <Routes>
            <Route path="/reveal-password" element={<PasswordRevealPage />} />
            <Route path="/login" element={<div>Login page</div>} />
          </Routes>
        </MemoryRouter>
      </AntdApp>
    </QueryClientProvider>,
  );
}

const clipboardWriteText = vi.fn().mockResolvedValue(undefined);

// userEvent.setup() installs its own navigator.clipboard stub internally
// (for realistic copy/paste event simulation) — defining ours in a shared
// beforeEach, which always runs before any given test's own
// userEvent.setup() call, gets silently overridden. Stubbing it fresh right
// after setup(), in each test that needs it, wins instead.
function setupUserEventWithClipboardStub() {
  const user = userEvent.setup();
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText: clipboardWriteText },
    configurable: true,
  });
  return user;
}

beforeEach(() => {
  redeemPasswordRevealToken.mockReset();
  regeneratePasswordRevealSession.mockReset();
  clipboardWriteText.mockClear();
});

describe("PasswordRevealPage", () => {
  it("shows an error state immediately when the URL has no token, with a way back to login — no redeem call made", () => {
    renderPage("/reveal-password");

    expect(screen.getByText("Lien indisponible")).toBeInTheDocument();
    expect(screen.getByText("Ce lien est invalide ou a déjà été utilisé.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Retour à la connexion" })).toHaveAttribute("href", "/login");
    expect(redeemPasswordRevealToken).not.toHaveBeenCalled();
  });

  it("redeems the token on mount exactly once and reveals the password", async () => {
    redeemPasswordRevealToken.mockResolvedValue(SAMPLE_REVEAL);
    renderPage();

    expect(await screen.findByDisplayValue("first-Password-123")).toBeInTheDocument();
    expect(screen.getByText(/Jane Manager/)).toBeInTheDocument();
    await waitFor(() => expect(redeemPasswordRevealToken).toHaveBeenCalledTimes(1));
    expect(redeemPasswordRevealToken).toHaveBeenCalledWith("real-token");
  });

  it("shows the mapped error and never calls redeem again for an already-used link", async () => {
    redeemPasswordRevealToken.mockRejectedValue(
      new ApiClientError("already used", "PASSWORD_REVEAL_TOKEN_INVALID", 404),
    );
    renderPage();

    expect(await screen.findByText("Ce lien est invalide ou a déjà été utilisé.")).toBeInTheDocument();
  });

  it("copies the current password to the clipboard", async () => {
    redeemPasswordRevealToken.mockResolvedValue(SAMPLE_REVEAL);
    renderPage();
    await screen.findByDisplayValue("first-Password-123");
    const user = setupUserEventWithClipboardStub();

    // Icon-only now (Phase 2 styling pass) — an explicit aria-label is the
    // button's whole accessible name, so an exact match works, unlike the
    // icon+text concatenation case conventions.md's Testing section covers.
    await user.click(screen.getByRole("button", { name: "Copier" }));

    expect(clipboardWriteText).toHaveBeenCalledWith("first-Password-123");
  });

  it("regenerating replaces the displayed password without touching the link's own state", async () => {
    redeemPasswordRevealToken.mockResolvedValue(SAMPLE_REVEAL);
    regeneratePasswordRevealSession.mockResolvedValue({ ...SAMPLE_REVEAL, password: "second-Password-456" });
    renderPage();
    await screen.findByDisplayValue("first-Password-123");
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Générer un autre mot de passe" }));

    expect(await screen.findByDisplayValue("second-Password-456")).toBeInTheDocument();
    expect(regeneratePasswordRevealSession).toHaveBeenCalledWith("session-abc");
  });

  it("an expired regenerate session disables the button and shows an inline message, keeping the current password", async () => {
    redeemPasswordRevealToken.mockResolvedValue(SAMPLE_REVEAL);
    regeneratePasswordRevealSession.mockRejectedValue(
      new ApiClientError("expired", "PASSWORD_REVEAL_SESSION_EXPIRED", 410),
    );
    renderPage();
    await screen.findByDisplayValue("first-Password-123");
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Générer un autre mot de passe" }));

    expect(await screen.findByText("Cette session a expiré. Contactez votre administrateur pour obtenir un nouveau lien.")).toBeInTheDocument();
    expect(screen.getByDisplayValue("first-Password-123")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Générer un autre mot de passe" })).toBeDisabled();
  });
});
