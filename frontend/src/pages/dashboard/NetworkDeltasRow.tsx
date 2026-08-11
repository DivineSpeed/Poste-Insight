import { Card, Col, Row, Statistic } from "antd";
import { useTranslation } from "react-i18next";
import type { NetworkDeltas, StatCard } from "../../api/dashboard.api";
import { currencyFormatter, numberFormatter } from "../../lib/formatters";
import { DeltaBadge } from "./DeltaBadge";
import styles from "./StatCardGrid.module.css";

interface DeltaCardConfig {
  key: keyof NetworkDeltas;
  labelKey: string;
  formatValue: (value: number) => string;
}

// The network-wide Performance/volume core set (modules.md module C) — the
// same 3 metrics RankingTable sorts on, network-wide instead of per-office.
// No CSI here (see NetworkDeltas' own note) and no workload/clients-per-agent
// (those are office-level operational signals, never generalized network-
// wide anywhere in modules.md).
const DELTA_CARD_CONFIG: DeltaCardConfig[] = [
  { key: "clientsCount", labelKey: "dashboard.network.deltas.clientsCount", formatValue: numberFormatter },
  { key: "opsCount", labelKey: "dashboard.network.deltas.opsCount", formatValue: numberFormatter },
  { key: "revenue", labelKey: "dashboard.network.deltas.revenue", formatValue: currencyFormatter },
];

interface NetworkDeltasRowProps {
  deltas: NetworkDeltas;
  /** The equal-length immediately-preceding range every delta above was computed against — see DeltaBadge. */
  previousPeriod: { from: string; to: string };
}

export function NetworkDeltasRow({ deltas, previousPeriod }: NetworkDeltasRowProps) {
  const { t } = useTranslation();

  return (
    <Row gutter={[16, 16]} className={styles.row}>
      {DELTA_CARD_CONFIG.map((config) => {
        const card: StatCard = deltas[config.key];
        return (
          <Col key={config.key} xs={12} sm={8} md={6} lg={6}>
            <Card size="small" className={styles.card}>
              <Statistic title={t(config.labelKey)} value={card.value === null ? "—" : config.formatValue(card.value)} />
              <div className={styles.delta}>
                <DeltaBadge deltaPercent={card.deltaPercent} higherIsBetter previousPeriod={previousPeriod} />
              </div>
            </Card>
          </Col>
        );
      })}
    </Row>
  );
}
