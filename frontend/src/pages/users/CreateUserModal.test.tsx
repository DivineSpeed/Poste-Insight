import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App as AntdApp } from "antd";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiClientError } from "../../api/http.types";
import "../../i18n";
import { CreateUserModal } from "./CreateUserModal";

const { createUser } = vi.hoisted(() => ({ createUser: vi.fn() }));

vi.mock("../../api/users.api", () => ({
  listUsers: vi.fn(),
  createUser,
  editUser: vi.fn(),
  getUserDetail: vi.fn(),
  setUserActive: vi.fn(),
  forceLogoutUser: vi.fn(),
  resetUserPassword: vi.fn(),
  deleteUser: vi.fn(),
}));

vi.mock("../../api/offices.api", () => ({
  listOffices: vi.fn().mockResolvedValue([{ id: "office-1", name: "Bureau Test", region: "Tunis" }]),
}));

function renderModal(onClose = vi.fn()) {
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <AntdApp>
        <CreateUserModal open onClose={onClose} />
      </AntdApp>
    </QueryClientProvider>,
  );
  return { onClose };
}

describe("CreateUserModal", () => {
  beforeEach(() => {
    createUser.mockReset();
  });

  it("shows a decorative password field with no regenerate icon", () => {
    renderModal();

    expect(screen.getByLabelText("Mot de passe")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Réinitialiser le mot de passe" })).not.toBeInTheDocument();
  });

  // Longer timeout: this test's multi-step Select + submit interaction
  // occasionally exceeds the 5s default when the full suite runs all
  // jsdom environments in parallel under load — the same class of
  // resource-contention flakiness already documented in changelog.md for
  // the backend suite (a transient Node segfault under concurrent load).
  // Confirmed non-flaky in isolation (3/3 runs); this is headroom for
  // contention, not a mask for a real bug.
  it("creates an Admin user and closes on success", async () => {
    createUser.mockResolvedValue({
      id: "u1",
      email: "new@example.com",
      fullName: "New User",
      role: "ADMIN",
      officeId: null,
      isActive: true,
      passwordResetRequested: false,
      passwordResetRequestedAt: null,
    });
    const { onClose } = renderModal();
    // pointerEventsCheck: 0 — AntD's Select dropdown intermittently leaves
    // an option's element in a transient pointer-events/position state in
    // jsdom right after opening, causing userEvent's default pointer-events
    // visibility check to hang or fail flakily on the very first click
    // after a Select opens. Documented userEvent workaround for exactly
    // this class of animated-third-party-dropdown flakiness.
    const user = userEvent.setup({ pointerEventsCheck: 0 });

    await user.type(screen.getByLabelText("Adresse e-mail"), "new@example.com");
    await user.type(screen.getByLabelText("Nom complet"), "New User");
    await user.click(screen.getByLabelText("Rôle"));
    await user.click(await screen.findByText("Administrateur"));
    await user.click(screen.getByRole("button", { name: "Créer" }));

    await waitFor(() => {
      expect(createUser).toHaveBeenCalledWith({ email: "new@example.com", fullName: "New User", role: "ADMIN" });
    });
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  }, 15000);

  it("reveals the office picker once Office Manager is selected as the role", async () => {
    renderModal();
    // pointerEventsCheck: 0 — AntD's Select dropdown intermittently leaves
    // an option's element in a transient pointer-events/position state in
    // jsdom right after opening, causing userEvent's default pointer-events
    // visibility check to hang or fail flakily on the very first click
    // after a Select opens. Documented userEvent workaround for exactly
    // this class of animated-third-party-dropdown flakiness.
    const user = userEvent.setup({ pointerEventsCheck: 0 });

    expect(screen.queryByLabelText("Bureau")).not.toBeInTheDocument();

    await user.click(screen.getByLabelText("Rôle"));
    await user.click(await screen.findByText("Chef de bureau"));

    expect(await screen.findByLabelText("Bureau")).toBeInTheDocument();
  });

  it("maps EMAIL_IN_USE onto the email field", async () => {
    createUser.mockRejectedValue(new ApiClientError("This email is already in use", "EMAIL_IN_USE", 409));
    renderModal();
    // pointerEventsCheck: 0 — AntD's Select dropdown intermittently leaves
    // an option's element in a transient pointer-events/position state in
    // jsdom right after opening, causing userEvent's default pointer-events
    // visibility check to hang or fail flakily on the very first click
    // after a Select opens. Documented userEvent workaround for exactly
    // this class of animated-third-party-dropdown flakiness.
    const user = userEvent.setup({ pointerEventsCheck: 0 });

    await user.type(screen.getByLabelText("Adresse e-mail"), "dup@example.com");
    await user.type(screen.getByLabelText("Nom complet"), "Dup User");
    await user.click(screen.getByLabelText("Rôle"));
    await user.click(await screen.findByText("Administrateur"));
    await user.click(screen.getByRole("button", { name: "Créer" }));

    expect(await screen.findByText("Cette adresse e-mail est déjà utilisée.")).toBeInTheDocument();
  });
});
