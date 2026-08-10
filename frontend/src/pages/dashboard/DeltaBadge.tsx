import { ArrowDownOutlined, ArrowUpOutlined } from "@ant-design/icons";
import { Typography } from "antd";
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
   * computed against (metrics.service.ts's previousPeriod()) — shown as a
   * caption so "what am I being compared to" is visible in the UI, not
   * just documented. Only rendered alongside a real delta: when
   * deltaPercent is null there was nothing to compare against in the
   * first place, so naming the (data-less) previous range would mislead
   * rather than clarify. */
  previousPeriod: { from: string; to: string };
}

// Extracted once CsiStatCard became a second real caller (StatCardsRow's
// plain cards were the first) — same delta-coloring rule for every stat
// card, CSI included.
export function DeltaBadge({ deltaPercent, higherIsBetter, previousPeriod }: DeltaBadgeProps) {
  const { t } = useTranslation();

  if (deltaPercent === null) {
    return <Text type="secondary">{t("dashboard.office.statCards.noDelta")}</Text>;
  }

  const comparedTo = (
    <Text type="secondary" className={styles.comparedTo}>
      {t("dashboard.office.statCards.comparedTo", { range: formatDateRange(previousPeriod.from, previousPeriod.to) })}
    </Text>
  );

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
        {comparedTo}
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
      {comparedTo}
    </>
  );
}
