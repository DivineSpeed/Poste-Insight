import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App as AntdApp } from "antd";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OfficeDashboard } from "../../api/dashboard.api";
import type { GetOfficeForecastResponse } from "../../api/forecasts.api";
import type { GetOfficeInsightsResponse } from "../../api/insights.api";
import "../../i18n";
import { currencyFormatter } from "../../lib/formatters";
import { OfficeForecastView } from "./OfficeForecastView";

const { getOfficeDashboard } = vi.hoisted(() => ({ getOfficeDashboard: vi.fn() }));
vi.mock("../../api/dashboard.api", () => ({ getOfficeDashboard }));

const { getOfficeForecast } = vi.hoisted(() => ({ getOfficeForecast: vi.fn() }));
vi.mock("../../api/forecasts.api", () => ({ getOfficeForecast }));

// InsightBubble (Phase 5) — mocked the same way dashboard.api/forecasts.api
// are, rather than letting its real fetch go out unmocked; InsightBubble.
// test.tsx covers its own open/close/regenerate behavior in isolation.
const { getOfficeInsights, regenerateInsight } = vi.hoisted(() => ({ getOfficeInsights: vi.fn(), regenerateInsight: vi.fn() }));
vi.mock("../../api/insights.api", () => ({ getOfficeInsights, regenerateInsight }));

const EMPTY_INSIGHTS: GetOfficeInsightsResponse = { insights: { clientsCount: null, revenue: null, opsCount: null } };

// Same reasoning as OfficeDashboardView.test.tsx: several charts mount at
// once via tabs, which reliably crashes real echarts-for-react under jsdom.
vi.mock("echarts-for-react", () => ({
  default: ({ option }: { option: { series?: { name?: string }[] } }) => <div data-testid="mock-chart">{option.series?.[0]?.name}</div>,
}));

const EMPTY_SIGNAL = { predictedValue: null, baselineValue: null, changePercent: null };

const SAMPLE_DASHBOARD: OfficeDashboard = {
  office: { id: "bureau-001", name: "Bureau de Poste Tunis 1", region: "Tunis" },
  period: { from: "2026-05-01", to: "2026-08-01", granularity: "daily", previous: { from: "2026-02-01", to: "2026-05-01" } },
  statCards: {
    clientsCount: { value: null, previousValue: null, deltaPercent: null },
    opsCount: { value: null, previousValue: null, deltaPercent: null },
    revenue: { value: null, previousValue: null, deltaPercent: null },
    avgWaitTimeMin: { value: null, previousValue: null, deltaPercent: null },
    avgProcessingTimeMin: { value: null, previousValue: null, deltaPercent: null },
    delayRatePercent: { value: null, previousValue: null, deltaPercent: null },
    csi: { value: null, previousValue: null, deltaPercent: null },
    workloadPerAgent: { value: null, previousValue: null, deltaPercent: null },
    clientsPerAgent: { value: null, previousValue: null, deltaPercent: null },
  },
  csiBreakdown: {
    complaint: { rawValue: null, weight: 0 },
    wait: { rawValue: null, weight: 0 },
    processing: { rawValue: null, weight: 0 },
    delay: { rawValue: null, weight: 0 },
  },
  trend: {
    performance: [{ periodStart: "2026-08-01", clientsCount: 100, opsCount: 200, revenue: 5000 }],
    qualityOfService: [],
  },
  networkAverageTrend: [],
  peakActivity: [],
};

function sampleForecast(revenueChangePercent: number | null): GetOfficeForecastResponse {
  const emptyMetricForecast = { daily: [], monthly: [] };
  return {
    office: { id: "bureau-001", name: "Bureau de Poste Tunis 1", region: "Tunis" },
    forecast: {
      // No confidenceLow/High here — clientsCount's tab is mounted by
      // default (initially active) and stays mounted once other tabs are
      // visited, so a real band here would leak into assertions scoped to
      // other tabs (AntD Tabs keeps inactive panes in the DOM).
      clientsCount: { daily: [{ periodStart: "2026-08-02", predictedValue: 110, confidenceLow: null, confidenceHigh: null }], monthly: [] },
      revenue: {
        daily: [{ periodStart: "2026-08-02", predictedValue: 900, confidenceLow: 800, confidenceHigh: 1000 }],
        monthly: [
          { periodStart: "2026-09-01", predictedValue: 30000, confidenceLow: null, confidenceHigh: null },
          { periodStart: "2026-10-01", predictedValue: 45000, confidenceLow: null, confidenceHigh: null },
        ],
      },
      opsCount: emptyMetricForecast,
    },
    predictedChangeSignals: {
      clientsCount: EMPTY_SIGNAL,
      revenue: revenueChangePercent === null ? EMPTY_SIGNAL : { predictedValue: 900, baselineValue: 1000, changePercent: revenueChangePercent },
      opsCount: EMPTY_SIGNAL,
    },
  };
}

function renderView() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <AntdApp>
        <OfficeForecastView officeId="bureau-001" />
      </AntdApp>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  getOfficeDashboard.mockReset().mockResolvedValue(SAMPLE_DASHBOARD);
  getOfficeForecast.mockReset().mockResolvedValue(sampleForecast(-10));
  getOfficeInsights.mockReset().mockResolvedValue(EMPTY_INSIGHTS);
  regenerateInsight.mockReset();
});

describe("OfficeForecastView", () => {
  it("fetches the near-term (daily) and long-term (monthly) historical trend plus the forecast, renders the office name", async () => {
    renderView();

    expect(await screen.findByText("Bureau de Poste Tunis 1")).toBeInTheDocument();
    expect(getOfficeDashboard).toHaveBeenCalledWith(expect.objectContaining({ officeId: "bureau-001", granularity: "daily" }));
    expect(getOfficeDashboard).toHaveBeenCalledWith(expect.objectContaining({ officeId: "bureau-001", granularity: "monthly" }));
    expect(getOfficeForecast).toHaveBeenCalledWith({ officeId: "bureau-001" });
  });

  it("renders one tab per metric, each with a near-term and a long-term chart", async () => {
    renderView();
    await screen.findByText("Bureau de Poste Tunis 1");

    expect(screen.getAllByText("Clients").length).toBeGreaterThan(0);
    // Two charts per tab (near-term + long-term) — same "inactive panes stay
    // mounted" reasoning as OfficeDashboardView.test.tsx, just with 2 charts
    // per tab now instead of 1.
    expect((await screen.findAllByTestId("mock-chart")).length).toBeGreaterThanOrEqual(2);

    fireEvent.click(screen.getByRole("tab", { name: "Opérations" }));
    expect((await screen.findAllByTestId("mock-chart")).length).toBeGreaterThanOrEqual(2);
  });

  it("shows the predicted-change stat card, colored, on every tab — not just Revenue's", async () => {
    renderView();
    await screen.findByText("Bureau de Poste Tunis 1");

    // Revenue's signal is negative (changePercent: -10) in this suite's
    // default mock. Built via the real formatter, not a hand-typed string —
    // fr-FR's thousands separator is U+202F, not a plain space.
    fireEvent.click(screen.getByRole("tab", { name: "Chiffre d'affaires" }));
    expect(await screen.findByText(currencyFormatter(900))).toBeInTheDocument();
    expect(screen.getByText("10 %")).toBeInTheDocument();
    // Regex, not an exact string — fr-FR's thousands separator (U+202F) is
    // easy to get byte-for-byte wrong in a hand-typed expectation.
    expect(screen.getByText(/vs 1.*000 TND le mois dernier/)).toBeInTheDocument();
  });

  it("shows a dash, not a stat, when a metric's signal has no baseline data", async () => {
    renderView();
    await screen.findByText("Bureau de Poste Tunis 1");

    // Clients/opsCount are EMPTY_SIGNAL in this suite's default mock.
    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
  });

  it("shows the peak predicted month on the Revenue tab", async () => {
    renderView();
    await screen.findByText("Bureau de Poste Tunis 1");

    fireEvent.click(screen.getByRole("tab", { name: "Chiffre d'affaires" }));

    // October (45000) is the higher of the two monthly forecast rows.
    // Regex, not an exact string built through currencyFormatter — fr-FR's
    // thousands separator (U+202F) doesn't survive Testing Library's own
    // whitespace normalization of the *query* the same way it does the
    // rendered DOM text, so an exact-string comparison intermittently
    // mismatches on any value ≥ 1000 (same trap as the earlier "vs 1 000
    // TND" assertion above).
    expect(await screen.findByText(/45.*000 TND/)).toBeInTheDocument();
  });

  it("shows the peak-month card's empty state when a metric has no forecast data at all", async () => {
    renderView();
    await screen.findByText("Bureau de Poste Tunis 1");

    // opsCount is entirely empty (no daily, no monthly) in this suite's
    // default mock — clientsCount's own monthly is also empty, so its
    // still-mounted (inactive) tab pane shows the same empty-state text,
    // hence getAllByText rather than getByText.
    fireEvent.click(screen.getByRole("tab", { name: "Opérations" }));

    expect(screen.getAllByText("Aucune prévision disponible").length).toBeGreaterThan(0);
  });

  it("shows an error alert when any fetch fails", async () => {
    getOfficeForecast.mockRejectedValue(new Error("network error"));
    renderView();

    expect(await screen.findByText("Impossible de charger les prévisions. Veuillez réessayer.")).toBeInTheDocument();
  });

  it("fetches insights for this office and follows the active tab into the insight bubble", async () => {
    getOfficeInsights.mockResolvedValue({
      insights: {
        clientsCount: {
          content: { headline: "Effectifs à renforcer", explanation: "x", recommendation: "Prévoyez plus de personnel." },
          lastGeneratedAt: new Date().toISOString(),
        },
        revenue: {
          content: { headline: "Baisse attendue", explanation: "x", recommendation: "Anticipez une baisse de revenus." },
          lastGeneratedAt: new Date().toISOString(),
        },
        opsCount: null,
      },
    });
    renderView();
    await screen.findByText("Bureau de Poste Tunis 1");
    const user = userEvent.setup();
    const bubble = screen.getByRole("button", { name: "Analyse IA de cette prévision" });

    expect(getOfficeInsights).toHaveBeenCalledWith({ officeId: "bureau-001" });

    // Default active tab is clientsCount.
    await user.click(bubble);
    expect(await screen.findByText("Effectifs à renforcer")).toBeInTheDocument();

    // Switching tabs updates the bubble's content live (it stays open).
    await user.click(screen.getByRole("tab", { name: "Chiffre d'affaires" }));
    expect(await screen.findByText("Baisse attendue")).toBeInTheDocument();
  });
});
