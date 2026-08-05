import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { EyeOutlined } from "@ant-design/icons";
import { describe, expect, it, vi } from "vitest";
import { ConfirmAction } from "./ConfirmAction";

describe("ConfirmAction", () => {
  it("fires onClick directly when no confirmTitle is given", async () => {
    const onClick = vi.fn();
    render(<ConfirmAction tooltip="Voir" icon={<EyeOutlined />} onClick={onClick} />);
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Voir" }));

    expect(onClick).toHaveBeenCalledOnce();
  });

  it("requires confirmation before calling onConfirm when confirmTitle is given", async () => {
    const onConfirm = vi.fn();
    render(<ConfirmAction tooltip="Supprimer" icon={<EyeOutlined />} confirmTitle="Confirmer ?" onConfirm={onConfirm} />);
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Supprimer" }));
    expect(onConfirm).not.toHaveBeenCalled();

    await user.click(await screen.findByRole("button", { name: "OK" }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it("shows a loading state on the default trigger", () => {
    render(<ConfirmAction tooltip="Régénérer" icon={<EyeOutlined />} onClick={vi.fn()} loading />);

    // AntD's Button loading state doesn't set the native `disabled`
    // attribute (it blocks clicks internally instead) — the loading class
    // is the actual observable marker.
    expect(screen.getByRole("button", { name: "Régénérer" })).toHaveClass("ant-btn-loading");
  });

  it("renders a custom trigger via children instead of the default icon button", () => {
    render(
      <ConfirmAction tooltip="Statut" confirmTitle="Confirmer ?" onConfirm={vi.fn()}>
        <button type="button">switch-like trigger</button>
      </ConfirmAction>,
    );

    expect(screen.getByText("switch-like trigger")).toBeInTheDocument();
  });
});
