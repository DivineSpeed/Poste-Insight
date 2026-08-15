import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App as AntdApp } from "antd";
import { beforeEach, describe, expect, it, vi } from "vitest";
import "../../i18n";
import { UserDetailDrawer } from "./UserDetailDrawer";

const { getUserDetail, editUser, resetUserPassword } = vi.hoisted(() => ({
  getUserDetail: vi.fn(),
  editUser: vi.fn(),
  resetUserPassword: vi.fn(),
}));

vi.mock("../../api/users.api", () => ({
  listUsers: vi.fn(),
  createUser: vi.fn(),
  editUser,
  getUserDetail,
  setUserActive: vi.fn(),
  forceLogoutUser: vi.fn(),
  resetUserPassword,
  deleteUser: vi.fn(),
}));

vi.mock("../../api/offices.api", () => ({
  listOffices: vi.fn().mockResolvedValue([{ id: "office-1", name: "Bureau Test", region: "Tunis" }]),
}));

const SAMPLE_DETAIL = {
  user: {
    id: "u1",
    email: "jane@example.com",
    fullName: "Jane Doe",
    role: "OFFICE_MANAGER",
    officeId: "office-1",
    isActive: true,
    passwordResetRequested: false,
    passwordResetRequestedAt: null,
  },
  activityLog: [{ id: "log1", eventType: "LOGIN", occurredAt: "2026-08-01T10:00:00.000Z" }],
};

function renderDrawer(userId: string | null) {
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <AntdApp>
        <UserDetailDrawer userId={userId} onClose={vi.fn()} />
      </AntdApp>
    </QueryClientProvider>,
  );
}

describe("UserDetailDrawer", () => {
  beforeEach(() => {
    getUserDetail.mockReset().mockResolvedValue(SAMPLE_DETAIL);
    editUser.mockReset().mockResolvedValue(SAMPLE_DETAIL.user);
    resetUserPassword.mockReset().mockResolvedValue(SAMPLE_DETAIL.user);
  });

  it("renders nothing open when userId is null", () => {
    renderDrawer(null);

    expect(screen.queryByText("Jane Doe")).not.toBeInTheDocument();
  });

  it("renders the user's profile once loaded, including the locked email/password rows", async () => {
    renderDrawer("u1");

    expect(await screen.findByText("Jane Doe")).toBeInTheDocument();
    // Email appears twice by design — once in the header, once as its own
    // "show all the details" profile row (see changelog.md).
    expect(screen.getAllByText("jane@example.com")).toHaveLength(2);
    expect(screen.getByText("••••••••")).toBeInTheDocument();
    expect(screen.getByText("Bureau Test")).toBeInTheDocument();
  });

  it("shows activity log entries on the Historique tab", async () => {
    renderDrawer("u1");
    await screen.findByText("Jane Doe");
    const user = userEvent.setup();

    await user.click(screen.getByRole("tab", { name: "Historique" }));

    expect(await screen.findByText("Connexion")).toBeInTheDocument();
  });

  it("saves an edit and returns to view mode", async () => {
    renderDrawer("u1");
    await screen.findByText("Jane Doe");
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: /Modifier/ }));
    const fullNameInput = await screen.findByLabelText("Nom complet");
    await user.clear(fullNameInput);
    await user.type(fullNameInput, "Jane Updated");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() => {
      expect(editUser).toHaveBeenCalledWith("u1", { fullName: "Jane Updated", role: "OFFICE_MANAGER", officeId: "office-1" });
    });
    expect(await screen.findByRole("button", { name: /Modifier/ })).toBeInTheDocument();
  });

  it("pre-fills the office field with the user's current office when editing starts", async () => {
    // Real bug, not hypothetical: officeId's Form.Item (preserve={false},
    // conditionally rendered once role resolves) was being pre-filled via
    // an imperative form.setFieldsValue() call fired before the Form ever
    // mounted, which raced the field's own registration — fixed by moving
    // to the Form's initialValues prop instead (see UserDetailDrawer.tsx).
    renderDrawer("u1");
    await screen.findByText("Jane Doe");
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: /Modifier/ }));
    await screen.findByLabelText("Nom complet");

    expect(screen.getByText("Bureau Test")).toBeInTheDocument();
  });

  it("locks the role field for an Office Manager — no promotion path", async () => {
    renderDrawer("u1");
    await screen.findByText("Jane Doe");
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: /Modifier/ }));
    await screen.findByLabelText("Nom complet");

    expect(screen.getByLabelText("Rôle")).toBeDisabled();
  });

  it("leaves the role field editable for an existing Admin (can still demote)", async () => {
    const adminDetail = {
      user: { ...SAMPLE_DETAIL.user, role: "ADMIN", officeId: null },
      activityLog: SAMPLE_DETAIL.activityLog,
    };
    getUserDetail.mockResolvedValue(adminDetail);
    renderDrawer("u1");
    await screen.findByText("Jane Doe");
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: /Modifier/ }));
    await screen.findByLabelText("Nom complet");

    expect(screen.getByLabelText("Rôle")).not.toBeDisabled();
  });

  it("regenerates the password from the locked field in edit mode", async () => {
    renderDrawer("u1");
    await screen.findByText("Jane Doe");
    const user = userEvent.setup();

    // No standalone reset-password action in view mode anymore — it now
    // lives next to the locked password field once editing starts (see
    // changelog.md: replaces the old standalone button).
    await user.click(screen.getByRole("button", { name: /Modifier/ }));
    await user.click(await screen.findByRole("button", { name: "Réinitialiser le mot de passe" }));
    await user.click(await screen.findByRole("button", { name: "OK" }));

    await waitFor(() => {
      expect(resetUserPassword).toHaveBeenCalledWith("u1");
    });
  });
});
