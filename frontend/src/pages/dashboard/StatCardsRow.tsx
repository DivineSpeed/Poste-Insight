import { Card, Col, Row, Statistic } from "antd";
import { useTranslation } from "react-i18next";
import type { StatCard, StatCards } from "../../api/dashboard.api";
import { DeltaBadge } from "./DeltaBadge";
import styles from "./StatCardsRow.module.css";

const numberFormatter = (value: number) => value.toLocaleString("fr-FR", { maximumFractionDigits: 0 });
const minutesFormatter = (value: number) => `${value.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} min`;
const percentFormatter = (value: number) => `${value.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`;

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
// until now (see metrics.service.ts's StatCards note). CSI is deliberately
// excluded here — it renders as its own CsiStatCard (the clickable
// breakdown card), not a plain Card like the rest.
const STAT_CARD_CONFIG: StatCardConfig[] = [
  { key: "clientsCount", labelKey: "dashboard.office.statCards.clientsCount", higherIsBetter: true, formatValue: numberFormatter },
  { key: "opsCount", labelKey: "dashboard.office.statCards.opsCount", higherIsBetter: true, formatValue: numberFormatter },
  { key: "revenue", labelKey: "dashboard.office.statCards.revenue", higherIsBetter: true, formatValue: numberFormatter },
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
  statCards: NonCsiStatCards;
}

export function StatCardsRow({ statCards }: StatCardsRowProps) {
  const { t } = useTranslation();

  return (
    <Row gutter={[16, 16]} className={styles.row}>
      {STAT_CARD_CONFIG.map((config) => {
        const card: StatCard = statCards[config.key];
        return (
          <Col key={config.key} xs={12} sm={8} md={6} lg={4}>
            <Card size="small" className={styles.card}>
              <Statistic title={t(config.labelKey)} value={card.value === null ? "—" : config.formatValue(card.value)} />
              <div className={styles.delta}>
                <DeltaBadge deltaPercent={card.deltaPercent} higherIsBetter={config.higherIsBetter} />
              </div>
            </Card>
          </Col>
        );
      })}
    </Row>
  );
}
