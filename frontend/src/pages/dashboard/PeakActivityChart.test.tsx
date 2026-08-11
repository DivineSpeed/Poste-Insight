import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import "../../i18n";
import { PeakActivityChart } from "./PeakActivityChart";

describe("PeakActivityChart (jsdom/canvas smoke check)", () => {
  it("renders without throwing when given real data", () => {
    render(
      <PeakActivityChart
        data={[
          { dayOfWeek: 1, opsCount: 200 },
          { dayOfWeek: 3, opsCount: 350 },
        ]}
      />,
    );
  });

  it("shows the empty state when there is no data", () => {
    render(<PeakActivityChart data={[]} />);

    expect(screen.getByText("Aucune donnée pour cette période.")).toBeInTheDocument();
  });
});
