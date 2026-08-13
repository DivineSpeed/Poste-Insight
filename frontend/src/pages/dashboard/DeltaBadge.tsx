import { ArrowDownOutlined, ArrowUpOutlined } from "@ant-design/icons";
import { Typography } from "antd";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { formatDateRange } from "../../lib/formatDate";
import styles from "./DeltaBadge.module.css";

const { Text } = Typography;

interface DeltaBadgeProps {
  deltaPercent: number | null;
  /** Whether an increase in this metric is a good thing. `null` for a
   * neutral/operational metric with no documented "good" direction
   * (workload/clients per agent — modules.md frames these as operational
   * signals, not something with a clear better/worse side) — shown
   * un-colored, direction only, rather than forcing a judgment the docs
   * don't support. */
  higherIsBetter: boolean | null;
  /** The equal-length immediately-preceding range this delta was actually
   * computed against (metrics.service.ts's previousPeriod()) — rendered as
   * "vs {range}". Every current dashboard stat-card caller compares
   * against a date range like this; mutually exclusive with `caption`. */
  previousPeriod?: { from: string; to: string };
  /** An already-formatted caption, for a caller whose comparison isn't a
   * date range (e.g. ForecastStatCards' "vs baseline value X" — a forecast
   * comparison has no from/to range to show). Takes priority over
   * previousPeriod when both are given. */
  caption?: ReactNode;
}

// Extracted once CsiStatCard became a second real caller (StatCardsRow's
// plain cards were the first) — same delta-coloring rule for every stat
// card, CSI included. `caption` generalizes it for a third caller
// (ForecastStatCards) whose "what am I compared to" isn't a date range.
export function DeltaBadge({ deltaPercent, higherIsBetter, previousPeriod, caption }: DeltaBadgeProps) {
  const { t } = useTranslation();

  if (deltaPercent === null) {
    return <Text type="secondary">{t("dashboard.office.statCards.noDelta")}</Text>;
  }

  const resolvedCaption = caption ?? (previousPeriod && (
    <Text type="secondary" className={styles.comparedTo}>
      {t("dashboard.office.statCards.comparedTo", { range: formatDateRange(previousPeriod.from, previousPeriod.to) })}
    </Text>
  ));

  if (deltaPercent === 0 || higherIsBetter === null) {
    // Neither an increase nor a decrease, or a metric with no good/bad
    // direction — coloring it either way would be misleading.
    const magnitude = `${Math.abs(deltaPercent).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`;
    const Icon = deltaPercent === 0 ? null : deltaPercent > 0 ? ArrowUpOutlined : ArrowDownOutlined;
    return (
      <>
        <Text type="secondary">
          {Icon && <Icon />} {magnitude}
        </Text>{" "}
        {resolvedCaption}
      </>
    );
  }

  const isIncrease = deltaPercent > 0;
  const isGood = isIncrease === higherIsBetter;
  const Icon = isIncrease ? ArrowUpOutlined : ArrowDownOutlined;

  return (
    <>
      <Text type={isGood ? "success" : "danger"}>
        <Icon /> {Math.abs(deltaPercent).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %
      </Text>{" "}
      {resolvedCaption}
    </>
  );
}
