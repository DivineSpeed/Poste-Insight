import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App as AntdApp } from "antd";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PREDICTION_METRIC } from "../../api/enums.generated";
import type { OfficeInsight } from "../../api/insights.api";
import "../../i18n";
import { InsightBubble } from "./InsightBubble";

const { regenerateInsight } = vi.hoisted(() => ({ regenerateInsight: vi.fn() }));
vi.mock("../../api/insights.api", () => ({ regenerateInsight }));

const BUBBLE_LABEL = "Analyse IA de cette prévision";

const SAMPLE_CONTENT = {
  headline: "Hausse d'activité attendue",
  explanation: "La prévision dépasse la référence historique récente.",
  recommendation: "Anticipez un pic d'activité la semaine prochaine.",
};

function sampleInsight(overrides: Partial<OfficeInsight["content"]> = {}): OfficeInsight {
  return { content: { ...SAMPLE_CONTENT, ...overrides }, lastGeneratedAt: new Date().toISOString() };
}

function renderBubble(insight: OfficeInsight | null | undefined, changePercent: number | null = null) {
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <AntdApp>
        <InsightBubble
          officeId="bureau-001"
          metric={PREDICTION_METRIC.REVENUE}
          metricLabel="Chiffre d'affaires"
          changePercent={changePercent}
          insight={insight}
        />
      </AntdApp>
    </QueryClientProvider>,
  );
}

describe("InsightBubble", () => {
  beforeEach(() => {
    regenerateInsight.mockReset();
  });

  it("stays closed until the bubble is clicked", () => {
    renderBubble(sampleInsight());

    expect(screen.queryByText(SAMPLE_CONTENT.headline)).not.toBeInTheDocument();
  });

  it("shows the headline, explanation, recommendation, and a relative generated-at caption once opened", async () => {
    renderBubble(sampleInsight());
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: BUBBLE_LABEL }));

    expect(await screen.findByText(SAMPLE_CONTENT.headline)).toBeInTheDocument();
    expect(screen.getByText(SAMPLE_CONTENT.explanation)).toBeInTheDocument();
    expect(screen.getByText(SAMPLE_CONTENT.recommendation)).toBeInTheDocument();
    expect(screen.getByText(/Générée/)).toBeInTheDocument();
  });

  it("renders the trend badge from the already-computed changePercent, not from the LLM output", async () => {
    renderBubble(sampleInsight(), 12.3);
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: BUBBLE_LABEL }));
    await screen.findByText(SAMPLE_CONTENT.headline);

    expect(screen.getByText("12,3 %")).toBeInTheDocument();
  });

  it("shows an empty state and a 'Générer' button when no insight exists yet", async () => {
    renderBubble(null);
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: BUBBLE_LABEL }));

    expect(await screen.findByText("Aucune analyse disponible pour le moment.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Générer/ })).toBeInTheDocument();
  });

  it("shows a loading spinner instead of empty/populated content while the query is still loading", async () => {
    renderBubble(undefined);
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: BUBBLE_LABEL }));

    expect(screen.queryByText("Aucune analyse disponible pour le moment.")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Régénérer/ })).toBeDisabled();
  });

  it("calls regenerateInsight with the current office/metric on click", async () => {
    renderBubble(sampleInsight());
    regenerateInsight.mockResolvedValue({ insight: sampleInsight() });
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: BUBBLE_LABEL }));
    await user.click(screen.getByRole("button", { name: /Régénérer/ }));

    await waitFor(() => expect(regenerateInsight).toHaveBeenCalledWith({ officeId: "bureau-001", metric: PREDICTION_METRIC.REVENUE }));
  });

  it("shows an error toast when regeneration fails", async () => {
    renderBubble(sampleInsight());
    regenerateInsight.mockRejectedValue(new Error("network error"));
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: BUBBLE_LABEL }));
    await user.click(screen.getByRole("button", { name: /Régénérer/ }));

    expect(await screen.findByText("Une erreur est survenue. Veuillez réessayer.")).toBeInTheDocument();
  });

  it("closes via the explicit close button", async () => {
    renderBubble(sampleInsight());
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: BUBBLE_LABEL }));
    expect(await screen.findByText(SAMPLE_CONTENT.headline)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Fermer" }));

    await waitFor(() => expect(screen.queryByText(SAMPLE_CONTENT.headline)).not.toBeInTheDocument());
  });

  it("stays open when clicking outside it — deliberately not the default AntD Popover behavior", async () => {
    renderBubble(sampleInsight());
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: BUBBLE_LABEL }));
    expect(await screen.findByText(SAMPLE_CONTENT.headline)).toBeInTheDocument();

    await user.click(document.body);

    expect(screen.getByText(SAMPLE_CONTENT.headline)).toBeInTheDocument();
  });
});
