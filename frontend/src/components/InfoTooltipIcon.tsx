import { InfoCircleOutlined } from "@ant-design/icons";
import { Tooltip } from "antd";
import type { ReactNode } from "react";
import styles from "./InfoTooltipIcon.module.css";

interface InfoTooltipIconProps {
  tooltip: ReactNode;
  ariaLabel: string;
}

// An "i" affordance explaining a stat/chart that isn't self-evident from its
// value alone (first built for CsiStatCard, now a second real caller —
// PeakActivityChart). Anchors to its parent's top-right corner, so the
// parent needs `position: relative`. stopPropagation on click so it never
// triggers a clickable parent (e.g. CsiStatCard's Popover-opening Card)
// instead of just showing its own tooltip.
export function InfoTooltipIcon({ tooltip, ariaLabel }: InfoTooltipIconProps) {
  return (
    <Tooltip title={tooltip}>
      <InfoCircleOutlined className={styles.infoIcon} onClick={(event) => event.stopPropagation()} aria-label={ariaLabel} />
    </Tooltip>
  );
}
