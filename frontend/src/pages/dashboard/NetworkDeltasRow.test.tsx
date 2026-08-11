import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { NetworkDeltas } from "../../api/dashboard.api";
import "../../i18n";
import { NetworkDeltasRow } from "./NetworkDeltasRow";

const EMPTY_CARD = { value: null, previousValue: null, deltaPercent: null };
const SAMPLE_PREVIOUS_PERIOD = { from: "2025-12-01", to: "2025-12-31" };

function buildDeltas(overrides: Partial<NetworkDeltas>): NetworkDeltas {
  return {
    clientsCount: EMPTY_CARD,
    opsCount: EMPTY_CARD,
    revenue: EMPTY_CARD,
    ...overrides,
  };
}

describe("NetworkDeltasRow", () => {
  it("renders the 3 network-wide cards with a good/bad-colored delta (all higher-is-better)", () => {
    render(<NetworkDeltasRow deltas={buildDeltas({ clientsCount: { value: 150, previousValue: 100, deltaPercent: 50 } })} previousPeriod={SAMPLE_PREVIOUS_PERIOD} />);

    expect(screen.getByText("150")).toBeInTheDocument();
    const delta = screen.getByText("50 %").closest("span");
    expect(delta).toHaveClass("ant-typography-success");
  });

  it("shows a placeholder instead of a delta when there's no prior period to compare against", () => {
    render(<NetworkDeltasRow deltas={buildDeltas({})} previousPeriod={SAMPLE_PREVIOUS_PERIOD} />);

    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
  });

  it("formats revenue with the shared currency formatter", () => {
    render(<NetworkDeltasRow deltas={buildDeltas({ revenue: { value: 500, previousValue: 400, deltaPercent: 25 } })} previousPeriod={SAMPLE_PREVIOUS_PERIOD} />);

    expect(screen.getByText("500 TND")).toBeInTheDocument();
  });
});
