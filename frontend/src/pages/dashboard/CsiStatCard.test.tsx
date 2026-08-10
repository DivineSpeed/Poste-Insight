import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { CsiBreakdown } from "../../api/dashboard.api";
import "../../i18n";
import { CsiStatCard } from "./CsiStatCard";

const BREAKDOWN: CsiBreakdown = {
  complaint: { rawValue: 3, weight: 0.4 },
  wait: { rawValue: 4.2, weight: 0.27 },
  processing: { rawValue: 3.1, weight: 0.2 },
  delay: { rawValue: 5, weight: 0.13 },
};
const SAMPLE_PREVIOUS_PERIOD = { from: "2025-12-01", to: "2025-12-31" };

describe("CsiStatCard", () => {
  it("shows the CSI value as a percentage and the label, with the breakdown popover closed by default", () => {
    render(<CsiStatCard statCard={{ value: 82.5, previousValue: 80, deltaPercent: 3.1 }} breakdown={BREAKDOWN} previousPeriod={SAMPLE_PREVIOUS_PERIOD} />);

    expect(screen.getByText("Indice de satisfaction (estimé)")).toBeInTheDocument();
    expect(screen.getByText("82,5 %")).toBeInTheDocument();
    expect(screen.queryByText("Réclamations")).not.toBeInTheDocument();
  });

  it("reveals each term's raw value (never the normalized score) and its percentage weight after clicking the card", async () => {
    render(<CsiStatCard statCard={{ value: 82.5, previousValue: 80, deltaPercent: 3.1 }} breakdown={BREAKDOWN} previousPeriod={SAMPLE_PREVIOUS_PERIOD} />);

    fireEvent.click(screen.getByText("Indice de satisfaction (estimé)"));

    expect(await screen.findByText("Réclamations")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument(); // complaint's raw count, not a rate/score
    expect(screen.getByText("4,2 min")).toBeInTheDocument(); // wait's raw minutes
    expect(screen.getByText("Poids : 40 %")).toBeInTheDocument();
  });

  it("shows an explicit 'not available' placeholder for a dropped term, instead of hiding it", async () => {
    const droppedComplaint: CsiBreakdown = { ...BREAKDOWN, complaint: { rawValue: null, weight: 0 } };
    render(<CsiStatCard statCard={{ value: 19.5, previousValue: null, deltaPercent: null }} breakdown={droppedComplaint} previousPeriod={SAMPLE_PREVIOUS_PERIOD} />);

    fireEvent.click(screen.getByText("Indice de satisfaction (estimé)"));

    expect(await screen.findByText("Réclamations")).toBeInTheDocument();
    expect(screen.getByText("Non disponible")).toBeInTheDocument();
  });

  it("has an info icon explaining how the score is calculated, which doesn't open the breakdown popover when clicked", () => {
    render(<CsiStatCard statCard={{ value: 82.5, previousValue: 80, deltaPercent: 3.1 }} breakdown={BREAKDOWN} previousPeriod={SAMPLE_PREVIOUS_PERIOD} />);

    fireEvent.click(screen.getByLabelText("Comment l'indice de satisfaction est calculé"));

    expect(screen.queryByText("Réclamations")).not.toBeInTheDocument();
  });
});
