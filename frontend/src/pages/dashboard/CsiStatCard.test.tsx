import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { CsiBreakdown } from "../../api/dashboard.api";
import "../../i18n";
import { CsiStatCard } from "./CsiStatCard";

const BREAKDOWN: CsiBreakdown = {
  complaint: { score: 0.95, weight: 0.4 },
  wait: { score: 0.5, weight: 0.27 },
  processing: { score: 0.5, weight: 0.2 },
  delay: { score: 0.9, weight: 0.13 },
};

describe("CsiStatCard", () => {
  it("shows the CSI value and label, with the breakdown collapsed by default", () => {
    render(<CsiStatCard statCard={{ value: 82.5, previousValue: 80, deltaPercent: 3.1 }} breakdown={BREAKDOWN} />);

    expect(screen.getByText("Indice de satisfaction (estimé)")).toBeInTheDocument();
    expect(screen.getByText("82,5")).toBeInTheDocument();
    expect(screen.queryByText("Réclamations")).not.toBeInTheDocument();
  });

  it("reveals the 4 component scores after clicking to expand", () => {
    render(<CsiStatCard statCard={{ value: 82.5, previousValue: 80, deltaPercent: 3.1 }} breakdown={BREAKDOWN} />);

    fireEvent.click(screen.getByText("Indice de satisfaction (estimé)"));

    expect(screen.getByText("Réclamations")).toBeInTheDocument();
    expect(screen.getByText("95 %")).toBeInTheDocument(); // complaint score
    expect(screen.getByText("Poids : 40 %")).toBeInTheDocument();
  });

  it("shows an explicit 'not available' placeholder for a dropped term, instead of hiding it", () => {
    const droppedComplaint: CsiBreakdown = { ...BREAKDOWN, complaint: { score: null, weight: 0 } };
    render(<CsiStatCard statCard={{ value: 19.5, previousValue: null, deltaPercent: null }} breakdown={droppedComplaint} />);

    fireEvent.click(screen.getByText("Indice de satisfaction (estimé)"));

    expect(screen.getByText("Réclamations")).toBeInTheDocument();
    expect(screen.getByText("Non disponible")).toBeInTheDocument();
  });
});
