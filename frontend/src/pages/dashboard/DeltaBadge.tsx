import { ArrowDownOutlined, ArrowUpOutlined } from "@ant-design/icons";
import { Typography } from "antd";
import { useTranslation } from "react-i18next";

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
}

// Extracted once CsiStatCard became a second real caller (StatCardsRow's
// plain cards were the first) — same delta-coloring rule for every stat
// card, CSI included.
export function DeltaBadge({ deltaPercent, higherIsBetter }: DeltaBadgeProps) {
  const { t } = useTranslation();

  if (deltaPercent === null) {
    return <Text type="secondary">{t("dashboard.office.statCards.noDelta")}</Text>;
  }
  if (deltaPercent === 0 || higherIsBetter === null) {
    // Neither an increase nor a decrease, or a metric with no good/bad
    // direction — coloring it either way would be misleading.
    const magnitude = `${Math.abs(deltaPercent).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`;
    const Icon = deltaPercent === 0 ? null : deltaPercent > 0 ? ArrowUpOutlined : ArrowDownOutlined;
    return (
      <Text type="secondary">
        {Icon && <Icon />} {magnitude}
      </Text>
    );
  }

  const isIncrease = deltaPercent > 0;
  const isGood = isIncrease === higherIsBetter;
  const Icon = isIncrease ? ArrowUpOutlined : ArrowDownOutlined;

  return (
    <Text type={isGood ? "success" : "danger"}>
      <Icon /> {Math.abs(deltaPercent).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %
    </Text>
  );
}
