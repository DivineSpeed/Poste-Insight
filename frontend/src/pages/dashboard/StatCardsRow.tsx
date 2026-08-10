import { Card, Col, Row, Statistic } from "antd";
import { useTranslation } from "react-i18next";
import type { CsiBreakdown, StatCard, StatCards } from "../../api/dashboard.api";
import { currencyFormatter, minutesFormatter, numberFormatter, percentFormatter } from "../../lib/formatters";
import { CsiStatCard } from "./CsiStatCard";
import { DeltaBadge } from "./DeltaBadge";
import styles from "./StatCardsRow.module.css";

type NonCsiStatCards = Omit<StatCards, "csi">;

interface StatCardConfig {
  key: keyof NonCsiStatCards;
  labelKey: string;
  /** null = neutral/operational metric with no documented good/bad direction — see DeltaBadge. */
  higherIsBetter: boolean | null;
  formatValue: (value: number) => string;
}

// modules.md's module C stat-card list (clients, ops, revenue, wait time,
// processing time, delay rate) plus workload/clients per agent — H's own
// metric menu defines these two but no module ever wired them into a UI
// until now (see metrics.service.ts's StatCards note). CSI itself is
// rendered separately below (CsiStatCard, same Col sizing) since it needs
// its own breakdown Popover — everything else here is a plain Card.
const STAT_CARD_CONFIG: StatCardConfig[] = [
  { key: "clientsCount", labelKey: "dashboard.office.statCards.clientsCount", higherIsBetter: true, formatValue: numberFormatter },
  { key: "opsCount", labelKey: "dashboard.office.statCards.opsCount", higherIsBetter: true, formatValue: numberFormatter },
  { key: "revenue", labelKey: "dashboard.office.statCards.revenue", higherIsBetter: true, formatValue: currencyFormatter },
  { key: "avgWaitTimeMin", labelKey: "dashboard.office.statCards.avgWaitTimeMin", higherIsBetter: false, formatValue: minutesFormatter },
  {
    key: "avgProcessingTimeMin",
    labelKey: "dashboard.office.statCards.avgProcessingTimeMin",
    higherIsBetter: false,
    formatValue: minutesFormatter,
  },
  { key: "delayRatePercent", labelKey: "dashboard.office.statCards.delayRatePercent", higherIsBetter: false, formatValue: percentFormatter },
  { key: "workloadPerAgent", labelKey: "dashboard.office.statCards.workloadPerAgent", higherIsBetter: null, formatValue: numberFormatter },
  { key: "clientsPerAgent", labelKey: "dashboard.office.statCards.clientsPerAgent", higherIsBetter: null, formatValue: numberFormatter },
];

interface StatCardsRowProps {
  statCards: StatCards;
  csiBreakdown: CsiBreakdown;
  /** The equal-length immediately-preceding range every delta above was computed against — see DeltaBadge. */
  previousPeriod: { from: string; to: string };
}

// Capped at 4 per row (md and lg both span=6) rather than growing to 6 at
// lg — live review found 6-per-row too cramped; fewer, bigger cards fill
// the page better than a denser grid on wide screens. CSI joins this same
// grid (same Col sizing) rather than sitting alone in its own row above it
// — once it was restyled to a normal card size, a lone card floating above
// a full grid looked more isolated than integrated; 8 cards fills exactly
// 2 clean rows at 4/row.
export function StatCardsRow({ statCards, csiBreakdown, previousPeriod }: StatCardsRowProps) {
  const { t } = useTranslation();

  return (
    <Row gutter={[16, 16]} className={styles.row}>
      {STAT_CARD_CONFIG.map((config) => {
        const card: StatCard = statCards[config.key];
        return (
          <Col key={config.key} xs={12} sm={8} md={6} lg={6}>
            <Card size="small" className={styles.card}>
              <Statistic title={t(config.labelKey)} value={card.value === null ? "—" : config.formatValue(card.value)} />
              <div className={styles.delta}>
                <DeltaBadge deltaPercent={card.deltaPercent} higherIsBetter={config.higherIsBetter} previousPeriod={previousPeriod} />
              </div>
            </Card>
          </Col>
        );
      })}
      <Col xs={12} sm={8} md={6} lg={6}>
        <CsiStatCard statCard={statCards.csi} breakdown={csiBreakdown} previousPeriod={previousPeriod} />
      </Col>
    </Row>
  );
}
