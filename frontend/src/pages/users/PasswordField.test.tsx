import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import "../../i18n";
import { PasswordField } from "./PasswordField";

describe("PasswordField", () => {
  it("renders no regenerate icon at all when not editable", () => {
    const onRegenerate = vi.fn();
    render(<PasswordField editable={false} onRegenerate={onRegenerate} />);

    expect(screen.queryByRole("button", { name: "Réinitialiser le mot de passe" })).not.toBeInTheDocument();
  });

  it("calls onRegenerate after confirming when editable", async () => {
    const onRegenerate = vi.fn();
    render(<PasswordField editable onRegenerate={onRegenerate} />);
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Réinitialiser le mot de passe" }));
    await user.click(await screen.findByRole("button", { name: "OK" }));

    expect(onRegenerate).toHaveBeenCalledOnce();
  });
});
