import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App as AntdApp } from "antd";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../../auth/AuthProvider";
import "../../i18n";
import UsersListPage from "./UsersListPage";

const { getCurrentUser, listUsers, getUserDetail, setUserActive, forceLogoutUser, deleteUser } = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  listUsers: vi.fn(),
  getUserDetail: vi.fn(),
  setUserActive: vi.fn(),
  forceLogoutUser: vi.fn(),
  deleteUser: vi.fn(),
}));

vi.mock("../../api/auth.api", () => ({
  getCurrentUser,
  login: vi.fn(),
  logout: vi.fn(),
  requestPasswordReset: vi.fn(),
}));

vi.mock("../../api/users.api", () => ({
  listUsers,
  createUser: vi.fn(),
  editUser: vi.fn(),
  getUserDetail,
  setUserActive,
  forceLogoutUser,
  resetUserPassword: vi.fn(),
  deleteUser,
}));

vi.mock("../../api/offices.api", () => ({
  listOffices: vi.fn().mockResolvedValue([]),
}));

// A different id than SAMPLE_USER below — otherwise every row action would
// be self-disabled (see UsersListPage's isSelf guard) and the action tests
// couldn't exercise them at all.
const CURRENT_ADMIN = { id: "admin-1", email: "admin@example.com", fullName: "Admin", role: "ADMIN", officeId: null };

const SAMPLE_USER = {
  id: "u1",
  email: "jane@example.com",
  fullName: "Jane Doe",
  role: "OFFICE_MANAGER",
  officeId: null,
  isActive: true,
  passwordResetRequested: false,
  passwordResetRequestedAt: null,
};

const SAMPLE_RESULT = { users: [SAMPLE_USER], total: 1, page: 1, pageSize: 20 };

function renderUsersListPage() {
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <AntdApp>
        <AuthProvider>
          <UsersListPage />
        </AuthProvider>
      </AntdApp>
    </QueryClientProvider>,
  );
}

describe("UsersListPage", () => {
  beforeEach(() => {
    getCurrentUser.mockReset().mockResolvedValue(CURRENT_ADMIN);
    listUsers.mockReset().mockResolvedValue(SAMPLE_RESULT);
    getUserDetail.mockReset().mockResolvedValue({ user: SAMPLE_USER, activityLog: [] });
    setUserActive.mockReset().mockResolvedValue(SAMPLE_USER);
    forceLogoutUser.mockReset().mockResolvedValue(SAMPLE_USER);
    deleteUser.mockReset().mockResolvedValue(undefined);
  });

  it("renders users returned by listUsers", async () => {
    renderUsersListPage();

    expect(await screen.findByText("Jane Doe")).toBeInTheDocument();
    expect(screen.getByText("jane@example.com")).toBeInTheDocument();
  });

  it("searches by name/email, re-querying with the search term", async () => {
    renderUsersListPage();
    await screen.findByText("Jane Doe");
    const user = userEvent.setup();

    await user.type(screen.getByPlaceholderText("Rechercher par nom ou e-mail"), "jane{enter}");

    await waitFor(() => {
      expect(listUsers).toHaveBeenCalledWith(expect.objectContaining({ search: "jane" }));
    });
  });

  it("opens the detail drawer when the view action is clicked", async () => {
    renderUsersListPage();
    await screen.findByText("Jane Doe");
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Voir les détails" }));

    expect(await screen.findByText("Détails utilisateur")).toBeInTheDocument();
    await waitFor(() => expect(getUserDetail).toHaveBeenCalledWith("u1"));
  });

  it("deactivates a user after confirming the status switch, showing a success toast", async () => {
    renderUsersListPage();
    await screen.findByText("Jane Doe");
    const user = userEvent.setup();

    await user.click(screen.getByRole("switch", { name: "Désactiver" }));
    await user.click(await screen.findByRole("button", { name: "OK" }));

    await waitFor(() => {
      expect(setUserActive).toHaveBeenCalledWith("u1", { isActive: false });
    });
    expect(await screen.findByText("Utilisateur désactivé.")).toBeInTheDocument();
  });

  it("reactivates a user after confirming the status switch, showing a success toast", async () => {
    listUsers.mockResolvedValue({ users: [{ ...SAMPLE_USER, isActive: false }], total: 1, page: 1, pageSize: 20 });
    renderUsersListPage();
    await screen.findByText("Jane Doe");
    const user = userEvent.setup();

    await user.click(screen.getByRole("switch", { name: "Réactiver" }));
    await user.click(await screen.findByRole("button", { name: "OK" }));

    await waitFor(() => {
      expect(setUserActive).toHaveBeenCalledWith("u1", { isActive: true });
    });
    expect(await screen.findByText("Utilisateur réactivé.")).toBeInTheDocument();
  });

  it("force-logs-out a user after confirming the row action, showing a success toast", async () => {
    renderUsersListPage();
    await screen.findByText("Jane Doe");
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Déconnexion forcée" }));
    await user.click(await screen.findByRole("button", { name: "OK" }));

    await waitFor(() => {
      expect(forceLogoutUser).toHaveBeenCalledWith("u1");
    });
    expect(await screen.findByText("Session de l'utilisateur terminée.")).toBeInTheDocument();
  });

  it("deletes a user after confirming the row action, showing a success toast", async () => {
    renderUsersListPage();
    await screen.findByText("Jane Doe");
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Supprimer" }));
    await user.click(await screen.findByRole("button", { name: "OK" }));

    await waitFor(() => {
      expect(deleteUser).toHaveBeenCalledWith("u1");
    });
    expect(await screen.findByText("Utilisateur supprimé.")).toBeInTheDocument();
  });

  it("opens the create-user modal when the create button is clicked", async () => {
    renderUsersListPage();
    await screen.findByText("Jane Doe");
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Créer un utilisateur" }));

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(screen.getByLabelText("Adresse e-mail")).toBeInTheDocument();
  });
});
