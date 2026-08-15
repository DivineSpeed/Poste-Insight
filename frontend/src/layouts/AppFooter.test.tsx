import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import "../i18n";
import { AppFooter } from "./AppFooter";

describe("AppFooter", () => {
  it("shows the current year in the copyright line", () => {
    render(<AppFooter />);

    const year = new Date().getFullYear();
    expect(screen.getByText(new RegExp(`© ${year} La Poste Tunisienne`))).toBeInTheDocument();
  });

  it("links Support to a mailto address", () => {
    render(<AppFooter />);

    // MailOutlined's own aria-label ("mail") prepends the link's visible
    // text in its computed accessible name ("mail Support", not just
    // "Support") — the same icon+text AntD gotcha conventions.md already
    // documents for buttons, needing a substring matcher here too.
    const link = screen.getByRole("link", { name: /Support/ });
    expect(link).toHaveAttribute("href", expect.stringMatching(/^mailto:/));
  });
});
