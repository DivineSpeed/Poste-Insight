import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App as AntdApp, ConfigProvider } from "antd";
import frFR from "antd/locale/fr_FR";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../../auth/AuthProvider";
import { MockEventSource } from "../../test/mockEventSource";
import "../../i18n";
import AnomaliesListPage from "./AnomaliesListPage";

const { getCurrentUser, listAnomalies, getAnomaly } = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  listAnomalies: vi.fn(),
  getAnomaly: vi.fn(),
}));

vi.mock("../../api/auth.api", () => ({
  getCurrentUser,
  login: vi.fn(),
  logout: vi.fn(),
  requestPasswordReset: vi.fn(),
}));

vi.mock("../../api/anomalies.api", () => ({ listAnomalies, getAnomaly }));

vi.mock("../../api/offices.api", () => ({
  listOffices: vi.fn().mockResolvedValue([{ id: "office-1", name: "Bureau de Poste Tunis 1", region: "Tunis" }]),
}));

const CURRENT_ADMIN = { id: "admin-1", email: "admin@example.com", fullName: "Admin", role: "ADMIN", officeId: null };
const CURRENT_MANAGER = {
  id: "manager-1",
  email: "manager@example.com",
  fullName: "Manager",
  role: "OFFICE_MANAGER",
  officeId: "office-1",
};

const SAMPLE_ANOMALY = {
  id: "anm-1",
  officeId: "office-1",
  occurredAt: "2026-01-05T10:00:00.000Z",
  anomalyScore: 0.87,
  details: { operation_type: "withdrawal", amount: 500, channel: "counter" },
  description: "Retrait inhabituel détecté",
  severity: "HIGH",
  patternInsight: null,
};

// The list's details-excerpt column renders "operation_type · amount ·
// channel" from SAMPLE_ANOMALY.details above — the actual AI description
// only appears in the detail Drawer now, not the list row.
const DETAILS_EXCERPT = "withdrawal · 500 · counter";

const SAMPLE_RESULT = { anomalies: [SAMPLE_ANOMALY], total: 1, page: 1, pageSize: 20 };

// Wrapped in ConfigProvider locale={frFR} to mirror main.tsx's real
// provider order — needed the moment a test depends on an AntD-internal
// locale string (RangePicker's default placeholders) rather than only this
// app's own i18n copy, which loads independently of ConfigProvider.
function renderAnomaliesListPage() {
  const queryClient = new QueryClient();
  render(
    <ConfigProvider locale={frFR}>
      <QueryClientProvider client={queryClient}>
        <AntdApp>
          <AuthProvider>
            <AnomaliesListPage />
          </AuthProvider>
        </AntdApp>
      </QueryClientProvider>
    </ConfigProvider>,
  );
}

beforeEach(() => {
  MockEventSource.instances = [];
  vi.stubGlobal("EventSource", MockEventSource);
  getCurrentUser.mockReset().mockResolvedValue(CURRENT_ADMIN);
  listAnomalies.mockReset().mockResolvedValue(SAMPLE_RESULT);
  getAnomaly.mockReset().mockResolvedValue(SAMPLE_ANOMALY);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("AnomaliesListPage", () => {
  it("renders anomalies returned by listAnomalies, with the office column for an Admin", async () => {
    renderAnomaliesListPage();

    expect(await screen.findByText(DETAILS_EXCERPT)).toBeInTheDocument();
    expect(screen.getByText("Bureau de Poste Tunis 1")).toBeInTheDocument();
    expect(screen.getByText("Élevée")).toBeInTheDocument();
  });

  it("hides the office column and filter for an Office Manager, but keeps severity/date filters", async () => {
    getCurrentUser.mockResolvedValue(CURRENT_MANAGER);
    renderAnomaliesListPage();

    await screen.findByText(DETAILS_EXCERPT);

    expect(screen.queryByText("Bureau de Poste Tunis 1")).not.toBeInTheDocument();
    // AntD's Select renders its placeholder as a sibling <span>, not a real
    // `placeholder` attribute (only RangePicker's <input> actually has
    // one) — a combobox count is what proves the office filter is
    // conditionally omitted entirely, not just visually empty.
    expect(screen.getAllByRole("combobox")).toHaveLength(1);
  });

  it("filters by office when an Admin picks one, resetting to page 1", async () => {
    renderAnomaliesListPage();
    await screen.findByText(DETAILS_EXCERPT);

    // Office renders first among the filters (severity second), so index 0
    // is stable — see the "hides the office column" test's own note on why
    // placeholder-based targeting doesn't work for an AntD Select.
    // rc-select's option selection is driven by its own onMouseDown
    // handling (to suppress input blur) rather than a plain click, which
    // userEvent's realistic pointer sequence doesn't reliably trigger
    // under jsdom — fireEvent.mouseDown to open, fireEvent.click on the
    // option is the reliable pattern for an AntD Select here.
    const [officeCombobox] = screen.getAllByRole("combobox");
    fireEvent.mouseDown(officeCombobox);
    const option = await screen.findByTitle("Bureau de Poste Tunis 1");
    fireEvent.click(option);

    await waitFor(() => {
      expect(listAnomalies).toHaveBeenCalledWith(expect.objectContaining({ officeId: "office-1", page: 1 }));
    });
  });

  it("filters by severity when one is picked, resetting to page 1", async () => {
    renderAnomaliesListPage();
    await screen.findByText(DETAILS_EXCERPT);

    // Severity is the second combobox for an Admin (office renders first).
    const [, severityCombobox] = screen.getAllByRole("combobox");
    fireEvent.mouseDown(severityCombobox);
    const option = await screen.findByTitle("Élevée");
    fireEvent.click(option);

    await waitFor(() => {
      expect(listAnomalies).toHaveBeenCalledWith(expect.objectContaining({ severity: ["HIGH"], page: 1 }));
    });
  });

  // No interaction test for the RangePicker filter itself: typing a date
  // and pressing Enter (the only realistic way to drive it headlessly,
  // since actually clicking calendar cells isn't a meaningfully more
  // representative user flow to script either) depends on rc-picker's own
  // internal per-field commit/focus timing, which never reliably reached
  // the outer onChange under jsdom despite several event-sequence attempts
  // — genuinely new, undocumented testing ground with no existing pattern
  // in this codebase to follow. The onChange handler itself is a plain
  // 6-line date→string mapping (AnomaliesListPage.tsx), not complex logic
  // worth fighting the library's internals to cover.

  it("opens the detail drawer when the view action is clicked", async () => {
    renderAnomaliesListPage();
    await screen.findByText(DETAILS_EXCERPT);
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Voir les détails" }));

    expect(await screen.findByText("Détail de l'anomalie")).toBeInTheDocument();
    await waitFor(() => expect(getAnomaly).toHaveBeenCalledWith("anm-1"));
  });

  it("shows a live-update banner when an anomaly.flagged event arrives, and refetches when clicked", async () => {
    renderAnomaliesListPage();
    await screen.findByText(DETAILS_EXCERPT);
    listAnomalies.mockClear();

    MockEventSource.instances[0].emit("anomaly.flagged", { ...SAMPLE_ANOMALY, id: "anm-2" });

    expect(await screen.findByText("1 nouvelle anomalie détectée")).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByText("Afficher"));

    await waitFor(() => expect(listAnomalies).toHaveBeenCalled());
    expect(screen.queryByText("1 nouvelle anomalie détectée")).not.toBeInTheDocument();
  });
});
