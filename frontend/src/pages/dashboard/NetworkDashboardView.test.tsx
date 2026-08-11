import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NetworkDashboard } from "../../api/dashboard.api";
import "../../i18n";
import { NetworkDashboardView } from "./NetworkDashboardView";

const { getNetworkDashboard } = vi.hoisted(() => ({ getNetworkDashboard: vi.fn() }));
vi.mock("../../api/dashboard.api", () => ({ getNetworkDashboard }));

// DataRefreshControl (US-17) lives in this view's own header — mocked here
// the same way dashboard.api is, rather than letting its real fetch calls
// go out unmocked; DataRefreshControl.test.tsx covers its own behavior.
const { getRefreshStatus, triggerRefresh } = vi.hoisted(() => ({
  getRefreshStatus: vi.fn(),
  triggerRefresh: vi.fn(),
}));
vi.mock("../../api/dataRefresh.api", () => ({ getRefreshStatus, triggerRefresh }));

// Same "impractical to test the real thing" reasoning as
// OfficeDashboardView.test.tsx — several charts mount/unmount via tab
// clicks and refetches, which reliably crashes echarts-for-react under
// jsdom.
vi.mock("echarts-for-react", () => ({
  default: ({ option }: { option: { title?: { text?: string } } }) => <div data-testid="mock-chart">{option.title?.text}</div>,
}));

const EMPTY_DELTA = { value: null, previousValue: null, deltaPercent: null };

const SAMPLE_DASHBOARD: NetworkDashboard = {
  period: { from: "2026-01-01", to: "2026-01-31", granularity: "daily", previous: { from: "2025-12-01", to: "2025-12-31" } },
  trend: {
    performance: [{ periodStart: "2026-01-01", clientsCount: 150, opsCount: 200, revenue: 5000 }],
    qualityOfService: [
      { periodStart: "2026-01-01", avgWaitTimeMin: 5, avgProcessingTimeMin: 3, complaintRatePercent: 1, delayRatePercent: 2, revenuePerClient: 33 },
    ],
  },
  deltas: {
    clientsCount: { value: 150, previousValue: 100, deltaPercent: 50 },
    opsCount: EMPTY_DELTA,
    revenue: EMPTY_DELTA,
  },
  // Deliberately distinct from deltas.clientsCount.value (150) and from
  // each other — a coincidental match would make getByText("150") ambiguous
  // (this bit a first draft of this fixture).
  ranking: [
    { officeId: "bureau-001", officeName: "Bureau de Poste Tunis 1", region: "Tunis", clientsCount: 90, revenue: 5000, opsCount: 200 },
    { officeId: "bureau-002", officeName: "Bureau de Poste Sfax 1", region: "Sfax", clientsCount: 60, revenue: 3000, opsCount: 120 },
  ],
};

function renderView(onSelectOffice = vi.fn()) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <NetworkDashboardView onSelectOffice={onSelectOffice} />
    </QueryClientProvider>,
  );
  return { onSelectOffice };
}

beforeEach(() => {
  getNetworkDashboard.mockReset().mockResolvedValue(SAMPLE_DASHBOARD);
  getRefreshStatus.mockReset().mockResolvedValue({ lastCompletedAt: null, isRefreshing: false });
  triggerRefresh.mockReset();
});

describe("NetworkDashboardView", () => {
  it("fetches and renders the network deltas and ranking table on the default Overview tab", async () => {
    renderView();

    // The page title ("Vue réseau") is static, unlike OfficeDashboardView's
    // data-dependent office name — wait on real fetched content instead so
    // this doesn't race the query.
    expect(await screen.findByText("Bureau de Poste Tunis 1")).toBeInTheDocument();
    expect(screen.getByText("150")).toBeInTheDocument(); // clientsCount delta card
    expect(screen.getByText("Bureau de Poste Sfax 1")).toBeInTheDocument();
    // No chart titles yet — those live on the other two tabs.
    expect(screen.queryByText("Chiffre d'affaires par client")).not.toBeInTheDocument();
  });

  it("switches to Performance/Quality of Service on click", async () => {
    renderView();
    await screen.findByText("Bureau de Poste Tunis 1");

    fireEvent.click(screen.getByText("Performance"));
    await waitFor(() => expect(screen.getAllByText("Clients").length).toBeGreaterThan(0));

    fireEvent.click(screen.getByText("Qualité de service"));
    expect(await screen.findByText("Chiffre d'affaires par client")).toBeInTheDocument();
  });

  it("calls onSelectOffice when a ranking row is clicked", async () => {
    const { onSelectOffice } = renderView();
    await screen.findByText("Bureau de Poste Tunis 1");

    fireEvent.click(screen.getByText("Bureau de Poste Tunis 1"));

    expect(onSelectOffice).toHaveBeenCalledWith("bureau-001");
  });

  it("refetches with a new sortBy when the ranking sort select changes", async () => {
    renderView();
    await screen.findByText("Bureau de Poste Tunis 1");
    getNetworkDashboard.mockClear();

    // Two Selects on this page (granularity, then the ranking sort) —
    // target by ordinal position, same pattern as
    // AnomaliesListPage.test.tsx (conventions.md's Select+jsdom note).
    fireEvent.mouseDown(screen.getAllByRole("combobox")[1]);
    fireEvent.click(await screen.findByTitle("Trier par : Clients"));

    await waitFor(() => {
      expect(getNetworkDashboard).toHaveBeenCalledWith(expect.objectContaining({ sortBy: "clientsCount" }));
    });
  });

  it("shows an error alert when the fetch fails", async () => {
    getNetworkDashboard.mockRejectedValue(new Error("network error"));
    renderView();

    expect(await screen.findByText("Impossible de charger le tableau de bord. Veuillez réessayer.")).toBeInTheDocument();
  });
});
