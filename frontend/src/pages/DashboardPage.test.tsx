import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OfficeDashboard, NetworkDashboard } from "../api/dashboard.api";
import { USER_ROLE } from "../api/enums.generated";
import { AuthContext } from "../auth/AuthContext";
import "../i18n";
import DashboardPage from "./DashboardPage";

const { getOfficeDashboard, getNetworkDashboard } = vi.hoisted(() => ({ getOfficeDashboard: vi.fn(), getNetworkDashboard: vi.fn() }));
vi.mock("../api/dashboard.api", () => ({ getOfficeDashboard, getNetworkDashboard }));

vi.mock("echarts-for-react", () => ({
  default: ({ option }: { option: { title?: { text?: string } } }) => <div data-testid="mock-chart">{option.title?.text}</div>,
}));

const EMPTY_STAT_CARD = { value: null, previousValue: null, deltaPercent: null };
const EMPTY_DELTA = { value: null, previousValue: null, deltaPercent: null };

const SAMPLE_OFFICE_DASHBOARD: OfficeDashboard = {
  office: { id: "bureau-001", name: "Bureau de Poste Tunis 1", region: "Tunis" },
  period: { from: "2026-01-01", to: "2026-01-31", granularity: "daily", previous: { from: "2025-12-01", to: "2025-12-31" } },
  statCards: {
    clientsCount: EMPTY_STAT_CARD,
    opsCount: EMPTY_STAT_CARD,
    revenue: EMPTY_STAT_CARD,
    avgWaitTimeMin: EMPTY_STAT_CARD,
    avgProcessingTimeMin: EMPTY_STAT_CARD,
    delayRatePercent: EMPTY_STAT_CARD,
    csi: EMPTY_STAT_CARD,
    workloadPerAgent: EMPTY_STAT_CARD,
    clientsPerAgent: EMPTY_STAT_CARD,
  },
  csiBreakdown: {
    complaint: { rawValue: null, weight: 0 },
    wait: { rawValue: null, weight: 0 },
    processing: { rawValue: null, weight: 0 },
    delay: { rawValue: null, weight: 0 },
  },
  trend: { performance: [], qualityOfService: [] },
  networkAverageTrend: [],
  peakActivity: [],
};

const SAMPLE_NETWORK_DASHBOARD: NetworkDashboard = {
  period: { from: "2026-01-01", to: "2026-01-31", granularity: "daily", previous: { from: "2025-12-01", to: "2025-12-31" } },
  trend: { performance: [], qualityOfService: [] },
  deltas: { clientsCount: EMPTY_DELTA, opsCount: EMPTY_DELTA, revenue: EMPTY_DELTA },
  ranking: [{ officeId: "bureau-001", officeName: "Bureau de Poste Tunis 1", region: "Tunis", clientsCount: 150, revenue: 5000, opsCount: 200 }],
};

function renderAs(role: (typeof USER_ROLE)[keyof typeof USER_ROLE], officeId: string | null) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <AuthContext.Provider value={{ user: { id: "u1", email: "u@example.com", fullName: "Test User", role, officeId }, isLoading: false }}>
      <QueryClientProvider client={queryClient}>
        <DashboardPage />
      </QueryClientProvider>
    </AuthContext.Provider>,
  );
}

beforeEach(() => {
  getOfficeDashboard.mockReset().mockResolvedValue(SAMPLE_OFFICE_DASHBOARD);
  getNetworkDashboard.mockReset().mockResolvedValue(SAMPLE_NETWORK_DASHBOARD);
});

describe("DashboardPage", () => {
  it("renders the locked office view for an Office Manager", async () => {
    renderAs(USER_ROLE.OFFICE_MANAGER, "bureau-001");

    expect(await screen.findByText("Bureau de Poste Tunis 1")).toBeInTheDocument();
    expect(getOfficeDashboard).toHaveBeenCalledWith(expect.objectContaining({ officeId: "bureau-001" }));
  });

  it("renders the network view for an Admin by default", async () => {
    renderAs(USER_ROLE.ADMIN, null);

    expect(await screen.findByText("Vue réseau")).toBeInTheDocument();
  });

  it("drills into an office's own view when an Admin clicks a ranking row, and back returns to the network view", async () => {
    renderAs(USER_ROLE.ADMIN, null);
    await screen.findByText("Bureau de Poste Tunis 1");

    fireEvent.click(screen.getByText("Bureau de Poste Tunis 1"));

    await waitFor(() => expect(getOfficeDashboard).toHaveBeenCalledWith(expect.objectContaining({ officeId: "bureau-001" })));
    expect(await screen.findByText("Retour à la vue réseau")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Retour à la vue réseau"));

    expect(await screen.findByText("Vue réseau")).toBeInTheDocument();
  });
});
