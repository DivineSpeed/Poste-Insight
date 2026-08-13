import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NetworkDashboard } from "../../api/dashboard.api";
import type { GetNetworkForecastResponse } from "../../api/forecasts.api";
import "../../i18n";
import { NetworkForecastView } from "./NetworkForecastView";

const { getNetworkDashboard } = vi.hoisted(() => ({ getNetworkDashboard: vi.fn() }));
vi.mock("../../api/dashboard.api", () => ({ getNetworkDashboard }));

const { getNetworkForecast } = vi.hoisted(() => ({ getNetworkForecast: vi.fn() }));
vi.mock("../../api/forecasts.api", () => ({ getNetworkForecast }));

vi.mock("../../api/offices.api", () => ({
  listOffices: vi.fn().mockResolvedValue([{ id: "bureau-001", name: "Bureau de Poste Tunis 1", region: "Tunis" }]),
}));

// DataRefreshControl (US-17) now lives in this view's own header — mocked
// here the same way dashboard.api/forecasts.api are, rather than letting
// its real fetch calls go out unmocked; DataRefreshControl.test.tsx covers
// its own behavior. Same pattern NetworkDashboardView.test.tsx already
// uses for its own copy of this control.
const { getRefreshStatus, triggerRefresh } = vi.hoisted(() => ({ getRefreshStatus: vi.fn(), triggerRefresh: vi.fn() }));
vi.mock("../../api/dataRefresh.api", () => ({ getRefreshStatus, triggerRefresh }));

// Same "impractical to test the real thing" reasoning as
// OfficeDashboardView.test.tsx — several charts mount via tab clicks, which
// reliably crashes real echarts-for-react under jsdom.
vi.mock("echarts-for-react", () => ({
  default: () => <div data-testid="mock-chart" />,
}));

const EMPTY_DELTA = { value: null, previousValue: null, deltaPercent: null };
const EMPTY_SIGNAL = { predictedValue: null, baselineValue: null, changePercent: null };

const SAMPLE_DASHBOARD: NetworkDashboard = {
  period: { from: "2026-05-01", to: "2026-08-01", granularity: "daily", previous: { from: "2026-02-01", to: "2026-05-01" } },
  trend: { performance: [{ periodStart: "2026-08-01", clientsCount: 500, opsCount: 900, revenue: 20000 }], qualityOfService: [] },
  deltas: { clientsCount: EMPTY_DELTA, opsCount: EMPTY_DELTA, revenue: EMPTY_DELTA },
  ranking: [],
};

const emptyMetricForecast = { daily: [], monthly: [] };
// 12 offices, not 2 — the leaderboard only shows the top/bottom 10, so a
// fixture with fewer than 11 offices can't actually distinguish "growth
// mode" from "decline mode" (both would trivially include every office).
// Sfax 2 (best) and Tunis 1 (worst) sit at opposite ends on purpose, with
// 10 filler offices between them, sorted descending by changePercent —
// matching computePredictedChangeRanking's own contract.
const SAMPLE_RANKING: GetNetworkForecastResponse["revenueChangeRanking"] = [
  { officeId: "bureau-020", officeName: "Bureau de Poste Sfax 2", region: "Sfax", predictedValue: 90000, baselineValue: 60000, changePercent: 50 },
  ...Array.from({ length: 10 }, (_, i) => ({
    officeId: `bureau-0${i + 2}`,
    officeName: `Bureau de Poste Filler ${i + 1}`,
    region: "Tunis",
    predictedValue: 60000,
    baselineValue: 55000,
    changePercent: 10 - i,
  })),
  { officeId: "bureau-001", officeName: "Bureau de Poste Tunis 1", region: "Tunis", predictedValue: 40000, baselineValue: 50000, changePercent: -20 },
];
const SAMPLE_FORECAST: GetNetworkForecastResponse = {
  forecast: { clientsCount: emptyMetricForecast, revenue: emptyMetricForecast, opsCount: emptyMetricForecast },
  predictedChangeSignals: { clientsCount: EMPTY_SIGNAL, revenue: EMPTY_SIGNAL, opsCount: EMPTY_SIGNAL },
  revenueChangeRanking: SAMPLE_RANKING,
};

function renderView(onSelectOffice = vi.fn()) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <NetworkForecastView onSelectOffice={onSelectOffice} />
    </QueryClientProvider>,
  );
  return { onSelectOffice };
}

beforeEach(() => {
  getNetworkDashboard.mockReset().mockResolvedValue(SAMPLE_DASHBOARD);
  getNetworkForecast.mockReset().mockResolvedValue(SAMPLE_FORECAST);
  getRefreshStatus.mockReset().mockResolvedValue({ lastCompletedAt: null, isRefreshing: false });
  triggerRefresh.mockReset();
});

describe("NetworkForecastView", () => {
  it("fetches the near-term (daily) and long-term (monthly) network historical trend plus the forecast, renders the network title", async () => {
    renderView();

    expect(await screen.findByText("Vue réseau")).toBeInTheDocument();
    expect(getNetworkDashboard).toHaveBeenCalledWith(expect.objectContaining({ granularity: "daily" }));
    expect(getNetworkDashboard).toHaveBeenCalledWith(expect.objectContaining({ granularity: "monthly" }));
    expect(getNetworkForecast).toHaveBeenCalled();
  });

  it("calls onSelectOffice when an office is picked from the selector", async () => {
    const { onSelectOffice } = renderView();
    await screen.findByText("Vue réseau");

    fireEvent.mouseDown(screen.getByRole("combobox"));
    fireEvent.click(await screen.findByTitle("Bureau de Poste Tunis 1"));

    // AntD Select's onChange passes (value, option) — two args, not one.
    expect(onSelectOffice).toHaveBeenCalledWith("bureau-001", expect.anything());
  });

  it("shows an error alert when either fetch fails", async () => {
    getNetworkForecast.mockRejectedValue(new Error("network error"));
    renderView();

    expect(await screen.findByText("Impossible de charger les prévisions. Veuillez réessayer.")).toBeInTheDocument();
  });

  it("renders the revenue leaderboard, defaulting to growth, and toggles to decline", async () => {
    const { onSelectOffice } = renderView();
    // Unlike "Vue réseau" (a static header, present from the very first
    // render), the tabs are conditionally rendered only once all three
    // queries (near-term/long-term dashboard + forecast) resolve — findBy,
    // not getBy, so this actually waits for that.
    fireEvent.click(await screen.findByRole("tab", { name: "Chiffre d'affaires" }));

    expect(await screen.findByText("Bureau de Poste Sfax 2")).toBeInTheDocument();
    expect(screen.queryByText("Bureau de Poste Tunis 1")).not.toBeInTheDocument();

    fireEvent.click(screen.getByText("Prévisions les plus faibles"));
    expect(await screen.findByText("Bureau de Poste Tunis 1")).toBeInTheDocument();
    expect(screen.queryByText("Bureau de Poste Sfax 2")).not.toBeInTheDocument();

    fireEvent.click(screen.getByText("Bureau de Poste Tunis 1"));
    expect(onSelectOffice).toHaveBeenCalledWith("bureau-001");
  });
});
