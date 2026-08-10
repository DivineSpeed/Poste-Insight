import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { StatCard, StatCards } from "../../api/dashboard.api";
import "../../i18n";
import { StatCardsRow } from "./StatCardsRow";

const EMPTY_CARD: StatCard = { value: null, previousValue: null, deltaPercent: null };

// StatCardsRow no longer renders CSI — it's its own CsiStatCard now (see
// CsiStatCard.test.tsx) — so `csi` isn't part of this component's props.
function buildStatCards(overrides: Partial<Omit<StatCards, "csi">>): Omit<StatCards, "csi"> {
  return {
    clientsCount: EMPTY_CARD,
    opsCount: EMPTY_CARD,
    revenue: EMPTY_CARD,
    avgWaitTimeMin: EMPTY_CARD,
    avgProcessingTimeMin: EMPTY_CARD,
    delayRatePercent: EMPTY_CARD,
    workloadPerAgent: EMPTY_CARD,
    clientsPerAgent: EMPTY_CARD,
    ...overrides,
  };
}

describe("StatCardsRow", () => {
  it("colors an increase as good for a higher-is-better metric (clients)", () => {
    render(<StatCardsRow statCards={buildStatCards({ clientsCount: { value: 150, previousValue: 100, deltaPercent: 50 } })} />);

    const delta = screen.getByText("50 %").closest("span");
    expect(delta).toHaveClass("ant-typography-success");
  });

  it("colors an increase as bad for a lower-is-better metric (wait time)", () => {
    render(<StatCardsRow statCards={buildStatCards({ avgWaitTimeMin: { value: 12, previousValue: 10, deltaPercent: 20 } })} />);

    const delta = screen.getByText("20 %").closest("span");
    expect(delta).toHaveClass("ant-typography-danger");
  });

  it("colors a decrease as good for a lower-is-better metric (delay rate)", () => {
    render(<StatCardsRow statCards={buildStatCards({ delayRatePercent: { value: 4, previousValue: 8, deltaPercent: -50 } })} />);

    const delta = screen.getByText("50 %").closest("span");
    expect(delta).toHaveClass("ant-typography-success");
  });

  it("shows a neutral (uncolored) delta for workload/clients-per-agent — no documented good/bad direction", () => {
    render(<StatCardsRow statCards={buildStatCards({ workloadPerAgent: { value: 30, previousValue: 20, deltaPercent: 50 } })} />);

    const delta = screen.getByText("50 %").closest("span");
    expect(delta).not.toHaveClass("ant-typography-success");
    expect(delta).not.toHaveClass("ant-typography-danger");
    expect(delta).toHaveClass("ant-typography-secondary");
  });

  it("shows a placeholder instead of a delta when there's no prior period to compare against", () => {
    render(<StatCardsRow statCards={buildStatCards({})} />);

    // Every card is EMPTY_CARD here, so every one shows the placeholder.
    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
  });
});
