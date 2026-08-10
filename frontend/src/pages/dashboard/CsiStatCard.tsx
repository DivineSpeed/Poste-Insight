import { ClockCircleOutlined, InboxOutlined, InfoCircleOutlined, RightOutlined, SyncOutlined, WarningOutlined } from "@ant-design/icons";
import { Card, Col, Popover, Row, Statistic, Tooltip, Typography } from "antd";
import type { ComponentType } from "react";
import { useTranslation } from "react-i18next";
import type { CsiBreakdown, StatCard as StatCardType } from "../../api/dashboard.api";
import { minutesFormatter, numberFormatter, percentFormatter } from "../../lib/formatters";
import { DeltaBadge } from "./DeltaBadge";
import styles from "./CsiStatCard.module.css";

const { Text } = Typography;

// Raw counts for complaint/delay (never a rate — see CsiTermBreakdown's own
// note on why a percentage there specifically reads as misleading), raw
// minutes for wait/processing — the term's own real-world number, not the
// normalized 0-1 score the formula scores on internally.
const CSI_TERMS: { key: keyof CsiBreakdown; labelKey: string; formatValue: (value: number) => string; icon: ComponentType<{ className?: string }> }[] = [
  { key: "complaint", labelKey: "dashboard.office.csiBreakdown.complaint", formatValue: numberFormatter, icon: WarningOutlined },
  { key: "wait", labelKey: "dashboard.office.csiBreakdown.wait", formatValue: minutesFormatter, icon: ClockCircleOutlined },
  { key: "processing", labelKey: "dashboard.office.csiBreakdown.processing", formatValue: minutesFormatter, icon: SyncOutlined },
  { key: "delay", labelKey: "dashboard.office.csiBreakdown.delay", formatValue: numberFormatter, icon: InboxOutlined },
];

// The formula's fixed nominal weights (modules.md/metrics.service.ts's
// CSI_WEIGHTS) — for the tooltip's illustrative "how it's weighted" text
// only. A given office's actual applied weight (shown on its own term
// card) can differ from this when a term was dropped and the rest
// renormalized — the tooltip explains the general formula, not this
// office's specific renormalization.
const NOMINAL_WEIGHTS: Record<keyof CsiBreakdown, number> = { complaint: 0.4, wait: 0.27, processing: 0.2, delay: 0.13 };

interface CsiStatCardProps {
  statCard: StatCardType;
  breakdown: CsiBreakdown;
  /** The equal-length immediately-preceding range the CSI delta was computed against — see DeltaBadge. */
  previousPeriod: { from: string; to: string };
}

// The one stat card that isn't a plain value — modules.md's "label it
// Estimated" honesty requirement plus the real weighted formula behind it
// (see metrics.service.ts's computeCsi) make it worth actually explaining,
// not just displaying. Sized and styled the same as every other stat card
// (StatCardsRow) — no accent color, no bigger footprint. Its breakdown
// opens as a click-triggered Popover beside the card (AntD's own
// positioning/animation/dismiss-on-outside-click, no hand-rolled
// equivalent needed) instead of pushing the card's own layout open — a
// `RightOutlined` chevron next to the label hints at the sideways-opening
// panel, replacing the old inline Collapse's downward chevron.
export function CsiStatCard({ statCard, breakdown, previousPeriod }: CsiStatCardProps) {
  const { t } = useTranslation();

  const tooltipContent = (
    <div>
      <div>{t("dashboard.office.csiBreakdown.tooltipIntro")}</div>
      <ul className={styles.tooltipList}>
        {CSI_TERMS.map((term) => (
          <li key={term.key}>
            <term.icon /> {t(term.labelKey)} — {percentFormatter(NOMINAL_WEIGHTS[term.key] * 100)}
          </li>
        ))}
      </ul>
      <div>{t("dashboard.office.csiBreakdown.tooltipFooter")}</div>
    </div>
  );

  const breakdownContent = (
    <Row gutter={[8, 8]}>
      {CSI_TERMS.map((term) => {
        const data = breakdown[term.key];
        return (
          <Col key={term.key} span={12}>
            <Card size="small" className={styles.termCard}>
              <div className={styles.termHeader}>
                <term.icon className={styles.termIcon} />
                <span className={styles.termLabel}>{t(term.labelKey)}</span>
              </div>
              {data.rawValue === null ? (
                <Text type="secondary">{t("dashboard.office.csiBreakdown.notAvailable")}</Text>
              ) : (
                <>
                  <div className={styles.termScore}>{term.formatValue(data.rawValue)}</div>
                  <Text type="secondary" className={styles.termWeight}>
                    {t("dashboard.office.csiBreakdown.weight", { weight: percentFormatter(data.weight * 100) })}
                  </Text>
                </>
              )}
            </Card>
          </Col>
        );
      })}
    </Row>
  );

  return (
    <Popover content={breakdownContent} placement="right" trigger="click" styles={{ body: { width: 380 } }}>
      <Card size="small" className={styles.card} hoverable>
        <Tooltip title={tooltipContent}>
          <InfoCircleOutlined
            className={styles.infoIcon}
            onClick={(event) => event.stopPropagation()}
            aria-label={t("dashboard.office.csiBreakdown.tooltipAriaLabel")}
          />
        </Tooltip>
        <Statistic
          title={
            <span className={styles.labelRow}>
              {t("dashboard.office.statCards.csi")} <RightOutlined className={styles.chevron} />
            </span>
          }
          value={statCard.value === null ? "—" : percentFormatter(statCard.value)}
        />
        <div className={styles.delta}>
          <DeltaBadge deltaPercent={statCard.deltaPercent} higherIsBetter previousPeriod={previousPeriod} />
        </div>
      </Card>
    </Popover>
  );
}
