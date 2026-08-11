import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App as AntdApp } from "antd";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiClientError } from "../../api/http.types";
import "../../i18n";
import { DataRefreshControl } from "./DataRefreshControl";

const { getRefreshStatus, triggerRefresh } = vi.hoisted(() => ({
  getRefreshStatus: vi.fn(),
  triggerRefresh: vi.fn(),
}));

vi.mock("../../api/dataRefresh.api", () => ({ getRefreshStatus, triggerRefresh }));

function renderControl() {
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <AntdApp>
        <DataRefreshControl />
      </AntdApp>
    </QueryClientProvider>,
  );
}

describe("DataRefreshControl", () => {
  beforeEach(() => {
    getRefreshStatus.mockReset();
    triggerRefresh.mockReset();
  });

  it("shows a never-refreshed placeholder and an enabled button when no refresh has completed yet", async () => {
    getRefreshStatus.mockResolvedValue({ lastCompletedAt: null, isRefreshing: false });
    renderControl();

    expect(await screen.findByText("Aucune actualisation")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Actualiser maintenant" })).toBeEnabled();
  });

  it("shows the relative time since the last completed refresh and disables the button during its cooldown", async () => {
    getRefreshStatus.mockResolvedValue({ lastCompletedAt: new Date().toISOString(), isRefreshing: false });
    renderControl();

    expect(await screen.findByText(/il y a/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Actualiser maintenant" })).toBeDisabled();
  });

  it("triggers a refresh on click when the button isn't cooling down", async () => {
    // A refresh from 5 minutes ago is past the 1-minute cooldown.
    getRefreshStatus.mockResolvedValue({
      lastCompletedAt: new Date(Date.now() - 5 * 60_000).toISOString(),
      isRefreshing: false,
    });
    triggerRefresh.mockResolvedValue({ lastCompletedAt: new Date().toISOString(), isRefreshing: false });
    renderControl();
    const user = userEvent.setup();

    // The button's accessible name is always present, but its disabled
    // state depends on the status query having actually settled — wait for
    // that (the relative-time label only renders once loaded) rather than
    // racing it.
    await screen.findByText(/il y a/);
    const button = screen.getByRole("button", { name: "Actualiser maintenant" });
    expect(button).toBeEnabled();
    await user.click(button);

    await waitFor(() => expect(triggerRefresh).toHaveBeenCalledTimes(1));
  });

  it("shows an error toast when the trigger fails", async () => {
    getRefreshStatus.mockResolvedValue({
      lastCompletedAt: new Date(Date.now() - 5 * 60_000).toISOString(),
      isRefreshing: false,
    });
    triggerRefresh.mockRejectedValue(new ApiClientError("BI/ML API unreachable", "BI_API_UNREACHABLE", 502));
    renderControl();
    const user = userEvent.setup();

    await screen.findByText(/il y a/);
    await user.click(screen.getByRole("button", { name: "Actualiser maintenant" }));

    expect(
      await screen.findByText("La source de données BI/ML est actuellement inaccessible. Veuillez réessayer plus tard."),
    ).toBeInTheDocument();
  });
});
