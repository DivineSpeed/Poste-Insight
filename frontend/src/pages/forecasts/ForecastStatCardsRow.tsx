import { Card, Col, Row, Statistic, Typography } from "antd";
import { useTranslation } from "react-i18next";
import type { PredictedChangeSignal } from "../../api/forecasts.api";
import { formatShortDate } from "../../lib/formatDate";
import { DeltaBadge } from "../dashboard/DeltaBadge";
import type { PeakForecastPoint } from "./buildForecastSeries";
import styles from "../dashboard/StatCardGrid.module.css";

const { Text } = Typography;

interface ForecastStatCardsRowProps {
  signal: PredictedChangeSignal;
  peakMonth: PeakForecastPoint | null;
  valueFormatter: (value: number) => string;
}

// Two cards (Phase 3C, live feedback: "just one card on top is too little"
// — a third "predicted range" card was tried and then dropped on further
// feedback as unneeded). Reuses StatCardGrid.module.css — the same shared
// row/card/delta CSS StatCardsRow/NetworkDeltasRow already use — and
// DeltaBadge for the signal card. The peak-month card is read directly off
// the forecast data already fetched by the view; no new backend endpoint.
export function ForecastStatCardsRow({ signal, peakMonth, valueFormatter }: ForecastStatCardsRowProps) {
  const { t } = useTranslation();

  return (
    <Row gutter={[16, 16]} className={styles.row}>
      <Col xs={24} sm={12}>
        <Card size="small" className={styles.card}>
          <Statistic
            title={t("forecasts.statCards.predictedNextMonth")}
            value={signal.predictedValue === null ? "—" : valueFormatter(signal.predictedValue)}
          />
          <div className={styles.delta}>
            <DeltaBadge
              deltaPercent={signal.changePercent}
              higherIsBetter
              caption={
                signal.baselineValue !== null && (
                  <Text type="secondary">{t("forecasts.statCards.comparedToBaseline", { value: valueFormatter(signal.baselineValue) })}</Text>
                )
              }
            />
          </div>
        </Card>
      </Col>

      <Col xs={24} sm={12}>
        <Card size="small" className={styles.card}>
          <Statistic title={t("forecasts.statCards.peakMonth")} value={peakMonth ? valueFormatter(peakMonth.predictedValue) : "—"} />
          <div className={styles.delta}>
            <Text type="secondary">{peakMonth ? formatShortDate(peakMonth.periodStart, "monthly") : t("forecasts.statCards.peakMonthUnavailable")}</Text>
          </div>
        </Card>
      </Col>
    </Row>
  );
}
