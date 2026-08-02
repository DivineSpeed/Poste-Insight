import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import App from "./App";
import "./i18n";

describe("App", () => {
  it("renders the home page with the translated app title", () => {
    render(<App />);

    expect(screen.getByText("Poste Insight")).toBeInTheDocument();
  });
});
