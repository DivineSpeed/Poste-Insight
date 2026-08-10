import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import "../../i18n";
import { TrendChart } from "./TrendChart";

describe("TrendChart (jsdom/canvas smoke check)", () => {
  it("renders without throwing when given real data", () => {
    render(
      <TrendChart
        title="Clients"
        granularity="daily"
        data={[
          { periodStart: "2026-01-01", value: 10 },
          { periodStart: "2026-01-02", value: 20 },
        ]}
      />,
    );
  });

  it("shows the empty state when every value is null", () => {
    render(
      <TrendChart
        title="Clients"
        granularity="daily"
        data={[
          { periodStart: "2026-01-01", value: null },
          { periodStart: "2026-01-02", value: null },
        ]}
      />,
    );

    expect(screen.getByText("Aucune donnée pour cette période.")).toBeInTheDocument();
  });
});
