import { ExclamationCircleFilled } from "@ant-design/icons";
import { Button, Popconfirm, Tooltip, theme } from "antd";
import type { ReactNode } from "react";

interface ConfirmActionProps {
  tooltip: string;
  icon?: ReactNode;
  danger?: boolean;
  disabled?: boolean;
  loading?: boolean;
  /** Fires directly on click when confirmTitle is omitted (e.g. "view", which needs no confirm step). Ignored once confirmTitle/onConfirm take over the click. */
  onClick?: () => void;
  confirmTitle?: string;
  onConfirm?: () => void;
  children?: ReactNode;
}

// Tooltip + optional Popconfirm + a trigger, composed once so every
// row/detail action (an icon button, or — for the status column — a
// Switch passed as children) gets the same confirm-then-act shape instead
// of hand-wiring Tooltip/Popconfirm at every call site. Omitting
// confirmTitle renders a plain tooltip with no confirm step (e.g. "view",
// which is harmless and idempotent) — onClick fires directly in that case.
// AntD's fr_FR locale (see main.tsx) already supplies Popconfirm's
// OK/Cancel button text, so no okText/cancelText props are needed here.
export function ConfirmAction({
  tooltip,
  icon,
  danger,
  disabled,
  loading,
  onClick,
  confirmTitle,
  onConfirm,
  children,
}: ConfirmActionProps) {
  const { token } = theme.useToken();
  const trigger = children ?? (
    <Button
      type="text"
      size="small"
      danger={danger}
      disabled={disabled}
      loading={loading}
      icon={icon}
      aria-label={tooltip}
      onClick={confirmTitle ? undefined : onClick}
    />
  );

  if (!confirmTitle) {
    return <Tooltip title={tooltip}>{trigger}</Tooltip>;
  }

  return (
    <Tooltip title={tooltip}>
      <Popconfirm
        title={confirmTitle}
        onConfirm={onConfirm}
        okType={danger ? "danger" : "primary"}
        // A branded icon instead of AntD's default orange — navy for a
        // routine confirm, the theme's own error color for a genuinely
        // destructive one, so the icon's color already signals the risk
        // level before reading the text.
        icon={<ExclamationCircleFilled style={{ color: danger ? token.colorError : token.colorPrimary }} />}
        placement="topRight"
      >
        {trigger}
      </Popconfirm>
    </Tooltip>
  );
}
