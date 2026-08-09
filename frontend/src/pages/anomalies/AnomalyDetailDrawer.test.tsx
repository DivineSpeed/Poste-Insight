import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import "../../i18n";
import { AnomalyDetailDrawer } from "./AnomalyDetailDrawer";

const { getAnomaly } = vi.hoisted(() => ({ getAnomaly: vi.fn() }));

vi.mock("../../api/anomalies.api", () => ({ getAnomaly, listAnomalies: vi.fn() }));
vi.mock("../../api/offices.api", () => ({
  listOffices: vi.fn().mockResolvedValue([{ id: "office-1", name: "Bureau de Poste Tunis 1", region: "Tunis" }]),
}));

const SAMPLE_ANOMALY = {
  id: "anm-1",
  officeId: "office-1",
  occurredAt: "2026-01-05T10:00:00.000Z",
  anomalyScore: 0.87,
  details: { montant: "500", canal: "guichet" },
  description: "Retrait inhabituel détecté",
  severity: "HIGH" as const,
  patternInsight: null,
};

function renderDrawer(anomalyId: string | null) {
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <AnomalyDetailDrawer anomalyId={anomalyId} onClose={vi.fn()} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  getAnomaly.mockReset().mockResolvedValue(SAMPLE_ANOMALY);
});

describe("AnomalyDetailDrawer", () => {
  it("renders nothing when anomalyId is null", () => {
    renderDrawer(null);
    expect(screen.queryByText("Détail de l'anomalie")).not.toBeInTheDocument();
  });

  it("fetches and renders the anomaly's description, severity, office, and score", async () => {
    renderDrawer("anm-1");

    expect(await screen.findByText("Retrait inhabituel détecté")).toBeInTheDocument();
    expect(screen.getByText("Élevée")).toBeInTheDocument();
    expect(screen.getByText("Bureau de Poste Tunis 1")).toBeInTheDocument();
    expect(screen.getByText("0.87")).toBeInTheDocument();
    expect(getAnomaly).toHaveBeenCalledWith("anm-1");
  });

  it("renders the raw details object generically as a key-value list", async () => {
    renderDrawer("anm-1");

    await screen.findByText("Retrait inhabituel détecté");
    expect(screen.getByText("montant")).toBeInTheDocument();
    expect(screen.getByText("500")).toBeInTheDocument();
    expect(screen.getByText("canal")).toBeInTheDocument();
    expect(screen.getByText("guichet")).toBeInTheDocument();
  });

  it("shows the no-details fallback when details is empty", async () => {
    getAnomaly.mockResolvedValue({ ...SAMPLE_ANOMALY, details: {} });
    renderDrawer("anm-1");

    expect(await screen.findByText("Aucun détail supplémentaire.")).toBeInTheDocument();
  });

  it("shows an explicit no-pattern-insight placeholder when null", async () => {
    renderDrawer("anm-1");

    await screen.findByText("Retrait inhabituel détecté");
    expect(screen.queryByText("Schéma récurrent détecté")).not.toBeInTheDocument();
    expect(screen.getByText("Aucun schéma récurrent identifié pour cette anomalie.")).toBeInTheDocument();
  });

  it("shows the pattern-insight callout when present", async () => {
    getAnomaly.mockResolvedValue({ ...SAMPLE_ANOMALY, patternInsight: "Se reproduit chaque lundi" });
    renderDrawer("anm-1");

    expect(await screen.findByText("Schéma récurrent détecté")).toBeInTheDocument();
    expect(screen.getByText("Se reproduit chaque lundi")).toBeInTheDocument();
  });
});
