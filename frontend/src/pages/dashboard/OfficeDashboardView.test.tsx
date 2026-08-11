import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OfficeDashboard } from "../../api/dashboard.api";
import "../../i18n";
import { OfficeDashboardView } from "./OfficeDashboardView";

const { getOfficeDashboard } = vi.hoisted(() => ({ getOfficeDashboard: vi.fn() }));
vi.mock("../../api/dashboard.api", () => ({ getOfficeDashboard }));

// Real echarts-for-react is exercised directly in TrendChart.test.tsx (one
// chart, no unmount mid-test) — that's a genuine, practical real-dependency
// test. This file mounts 8 charts at once and switches/unmounts them via
// tab clicks and refetches, which reliably crashes under jsdom: ECharts'
// async ZRender animation flush runs after Testing Library's cleanup has
// already torn down the canvas, hitting a null canvas context
// ("Cannot read properties of null (reading 'clearRect')"). Mocked here for
// the same "impractical to test the real thing" reason clients/llm/
// client.test.ts mocks fetch — see conventions.md's Testing section.
vi.mock("echarts-for-react", () => ({
  default: ({ option }: { option: { title?: { text?: string } } }) => <div data-testid="mock-chart">{option.title?.text}</div>,
}));

const EMPTY_STAT_CARD = { value: null, previousValue: null, deltaPercent: null };

const SAMPLE_DASHBOARD: OfficeDashboard = {
  office: { id: "bureau-001", name: "Bureau de Poste Tunis 1", region: "Tunis" },
  period: { from: "2026-01-01", to: "2026-01-31", granularity: "daily", previous: { from: "2025-12-01", to: "2025-12-31" } },
  statCards: {
    clientsCount: { value: 150, previousValue: 100, deltaPercent: 50 },
    opsCount: EMPTY_STAT_CARD,
    revenue: EMPTY_STAT_CARD,
    avgWaitTimeMin: EMPTY_STAT_CARD,
    avgProcessingTimeMin: EMPTY_STAT_CARD,
    delayRatePercent: EMPTY_STAT_CARD,
    csi: { value: 82.5, previousValue: 80, deltaPercent: 3.1 },
    workloadPerAgent: EMPTY_STAT_CARD,
    clientsPerAgent: EMPTY_STAT_CARD,
  },
  csiBreakdown: {
    complaint: { rawValue: 3, weight: 0.4 },
    wait: { rawValue: 4.2, weight: 0.27 },
    processing: { rawValue: 3.1, weight: 0.2 },
    delay: { rawValue: 5, weight: 0.13 },
  },
  trend: {
    performance: [{ periodStart: "2026-01-01", clientsCount: 150, opsCount: 200, revenue: 5000 }],
    qualityOfService: [
      { periodStart: "2026-01-01", avgWaitTimeMin: 5, avgProcessingTimeMin: 3, complaintRatePercent: 1, delayRatePercent: 2, revenuePerClient: 33 },
    ],
  },
  networkAverageTrend: [
    { periodStart: "2026-01-01", avgWaitTimeMin: 9, avgProcessingTimeMin: 5, complaintRatePercent: 2, delayRatePercent: 9, revenuePerClient: 79 },
  ],
  peakActivity: [
    { dayOfWeek: 1, opsCount: 200 },
    { dayOfWeek: 3, opsCount: 350 },
  ],
};

function renderView() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <OfficeDashboardView officeId="bureau-001" />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  getOfficeDashboard.mockReset().mockResolvedValue(SAMPLE_DASHBOARD);
});

describe("OfficeDashboardView", () => {
  it("fetches with the given officeId and renders the office name once loaded", async () => {
    renderView();

    expect(await screen.findByText("Bureau de Poste Tunis 1")).toBeInTheDocument();
    expect(getOfficeDashboard).toHaveBeenCalledWith(expect.objectContaining({ officeId: "bureau-001" }));
  });

  it("renders the stat cards from the fetched data", async () => {
    renderView();

    await screen.findByText("Bureau de Poste Tunis 1");
    expect(screen.getByText("150")).toBeInTheDocument();
    expect(screen.getByText("82,5 %")).toBeInTheDocument();
  });

  it("defaults to the Overview tab (stat cards + CSI), and switches to Performance/Quality of Service on click", async () => {
    renderView();
    await screen.findByText("Bureau de Poste Tunis 1");

    // Overview tab's own content (stat cards, CSI card, peak-activity chart)
    // is visible by default — the Performance/Quality of Service trend
    // charts live only on their own tabs.
    expect(screen.getByText("Indice de satisfaction (estimé)")).toBeInTheDocument();
    expect(screen.getByText("Activité par jour de la semaine")).toBeInTheDocument();
    expect(screen.queryByText("Chiffre d'affaires par client")).not.toBeInTheDocument();

    fireEvent.click(screen.getByText("Performance"));
    // "Clients" also labels a stat card on the Overview tab (AntD Tabs may
    // keep it mounted for its own transition), so assert at least one match
    // rather than assuming a single one.
    await waitFor(() => expect(screen.getAllByText("Clients").length).toBeGreaterThan(0));

    fireEvent.click(screen.getByText("Qualité de service"));
    expect(await screen.findByText("Chiffre d'affaires par client")).toBeInTheDocument();
  });

  it("refetches with an explicit granularity when the selector is changed away from Auto", async () => {
    renderView();
    await screen.findByText("Bureau de Poste Tunis 1");
    getOfficeDashboard.mockClear();

    const combobox = screen.getAllByRole("combobox").find((el) => el.closest(".ant-select")) ?? screen.getAllByRole("combobox")[1];
    fireEvent.mouseDown(combobox);
    fireEvent.click(await screen.findByTitle("Mensuelle"));

    await waitFor(() => {
      expect(getOfficeDashboard).toHaveBeenCalledWith(expect.objectContaining({ granularity: "monthly" }));
    });
  });

  it("shows an error alert when the fetch fails", async () => {
    getOfficeDashboard.mockRejectedValue(new Error("network error"));
    renderView();

    expect(await screen.findByText("Impossible de charger le tableau de bord. Veuillez réessayer.")).toBeInTheDocument();
  });
});
