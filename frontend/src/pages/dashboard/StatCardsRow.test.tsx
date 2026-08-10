import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { CsiBreakdown, StatCard, StatCards } from "../../api/dashboard.api";
import "../../i18n";
import { StatCardsRow } from "./StatCardsRow";

const EMPTY_CARD: StatCard = { value: null, previousValue: null, deltaPercent: null };
const SAMPLE_PREVIOUS_PERIOD = { from: "2025-12-01", to: "2025-12-31" };
const SAMPLE_CSI_BREAKDOWN: CsiBreakdown = {
  complaint: { rawValue: 3, weight: 0.4 },
  wait: { rawValue: 4.2, weight: 0.27 },
  processing: { rawValue: 3.1, weight: 0.2 },
  delay: { rawValue: 5, weight: 0.13 },
};

// CSI now joins this same grid (StatCardsRow.tsx renders its own
// CsiStatCard as one more Col) — every fixture needs a `csi` card too.
function buildStatCards(overrides: Partial<StatCards>): StatCards {
  return {
    clientsCount: EMPTY_CARD,
    opsCount: EMPTY_CARD,
    revenue: EMPTY_CARD,
    avgWaitTimeMin: EMPTY_CARD,
    avgProcessingTimeMin: EMPTY_CARD,
    delayRatePercent: EMPTY_CARD,
    csi: EMPTY_CARD,
    workloadPerAgent: EMPTY_CARD,
    clientsPerAgent: EMPTY_CARD,
    ...overrides,
  };
}

function renderStatCardsRow(statCards: StatCards) {
  render(<StatCardsRow statCards={statCards} csiBreakdown={SAMPLE_CSI_BREAKDOWN} previousPeriod={SAMPLE_PREVIOUS_PERIOD} />);
}

describe("StatCardsRow", () => {
  it("colors an increase as good for a higher-is-better metric (clients)", () => {
    renderStatCardsRow(buildStatCards({ clientsCount: { value: 150, previousValue: 100, deltaPercent: 50 } }));

    const delta = screen.getByText("50 %").closest("span");
    expect(delta).toHaveClass("ant-typography-success");
  });

  it("colors an increase as bad for a lower-is-better metric (wait time)", () => {
    renderStatCardsRow(buildStatCards({ avgWaitTimeMin: { value: 12, previousValue: 10, deltaPercent: 20 } }));

    const delta = screen.getByText("20 %").closest("span");
    expect(delta).toHaveClass("ant-typography-danger");
  });

  it("colors a decrease as good for a lower-is-better metric (delay rate)", () => {
    renderStatCardsRow(buildStatCards({ delayRatePercent: { value: 4, previousValue: 8, deltaPercent: -50 } }));

    const delta = screen.getByText("50 %").closest("span");
    expect(delta).toHaveClass("ant-typography-success");
  });

  it("shows a neutral (uncolored) delta for workload/clients-per-agent — no documented good/bad direction", () => {
    renderStatCardsRow(buildStatCards({ workloadPerAgent: { value: 30, previousValue: 20, deltaPercent: 50 } }));

    const delta = screen.getByText("50 %").closest("span");
    expect(delta).not.toHaveClass("ant-typography-success");
    expect(delta).not.toHaveClass("ant-typography-danger");
    expect(delta).toHaveClass("ant-typography-secondary");
  });

  it("shows a placeholder instead of a delta when there's no prior period to compare against", () => {
    renderStatCardsRow(buildStatCards({}));

    // Every card is EMPTY_CARD here, so every one shows the placeholder.
    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
  });

  it("renders CSI as one more card in the same grid", () => {
    renderStatCardsRow(buildStatCards({ csi: { value: 82.5, previousValue: 80, deltaPercent: 3.1 } }));

    expect(screen.getByText("Indice de satisfaction (estimé)")).toBeInTheDocument();
    expect(screen.getByText("82,5 %")).toBeInTheDocument();
  });
});
