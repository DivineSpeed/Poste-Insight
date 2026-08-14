import { Alert, Spin, Typography } from "antd";
import dayjs from "dayjs";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PREDICTION_METRIC } from "../../api/enums.generated";
import type { PredictionMetric } from "../../api/enums.generated";
import { useOfficeDashboard } from "../../hooks/useDashboard";
import { useOfficeForecast } from "../../hooks/useForecasts";
import { useOfficeInsights } from "../../hooks/useInsights";
import {
  buildOfficeMetricSeries,
  extractHistoricalPoints,
  findPeakForecastMonth,
  FORECAST_LONG_TERM_HISTORY_MONTHS,
  FORECAST_NEAR_TERM_HISTORY_DAYS,
} from "./buildForecastSeries";
import { ForecastMetricTabs } from "./ForecastMetricTabs";
import type { ForecastMetricData } from "./ForecastMetricTabs";
import { InsightBubble } from "./InsightBubble";
import styles from "../dashboard/DashboardViewLayout.module.css";

const { Title } = Typography;

interface OfficeForecastViewProps {
  officeId: string;
}

const METRICS = ["clientsCount", "revenue", "opsCount"] as const;

// Tab keys (camelCase, matching ForecastMetricTabs/dashboard.office.statCards)
// -> the backend's PredictionMetric enum (SCREAMING_SNAKE_CASE) — needed
// only here, to call the insights API with the currently active tab.
const METRIC_ENUM: Record<(typeof METRICS)[number], PredictionMetric> = {
  clientsCount: PREDICTION_METRIC.CLIENTS_COUNT,
  revenue: PREDICTION_METRIC.REVENUE,
  opsCount: PREDICTION_METRIC.OPS_COUNT,
};

// Module D's shared "office view" (modules.md) — an Office Manager's own
// (locked) office, or an Administrator drilled in from the network view.
// Unlike OfficeDashboardView, there's no date-range/granularity picker: the
// forecast endpoint always serves the whole stored window. Two separate
// historical fetches feed the two charts each metric tab now renders
// (Phase 3B) — a near-term daily one (matching the forecast's own 30-day
// daily window 1:1) and a long-term monthly one (trailing
// FORECAST_LONG_TERM_HISTORY_MONTHS, feeding the long-term trend chart).
export function OfficeForecastView({ officeId }: OfficeForecastViewProps) {
  const { t } = useTranslation();
  const today = dayjs();
  const [activeMetric, setActiveMetric] = useState<(typeof METRICS)[number]>("clientsCount");

  const nearTermFrom = today.subtract(FORECAST_NEAR_TERM_HISTORY_DAYS - 1, "day").format("YYYY-MM-DD");
  const longTermFrom = today.subtract(FORECAST_LONG_TERM_HISTORY_MONTHS, "month").format("YYYY-MM-DD");
  const to = today.format("YYYY-MM-DD");

  const { data: nearTermDashboard, isLoading: isNearTermLoading, isError: isNearTermError } = useOfficeDashboard({
    officeId,
    from: nearTermFrom,
    to,
    granularity: "daily",
  });
  const { data: longTermDashboard, isLoading: isLongTermLoading, isError: isLongTermError } = useOfficeDashboard({
    officeId,
    from: longTermFrom,
    to,
    granularity: "monthly",
  });
  const { data: forecast, isLoading: isForecastLoading, isError: isForecastError } = useOfficeForecast({ officeId });
  const { data: insights } = useOfficeInsights({ officeId });

  const isLoading = isNearTermLoading || isLongTermLoading || isForecastLoading;
  const isError = isNearTermError || isLongTermError || isForecastError;

  const dataByMetric =
    nearTermDashboard && longTermDashboard && forecast
      ? METRICS.reduce(
          (acc, metric) => {
            const metricForecast = forecast.forecast[metric];
            acc[metric] = {
              nearTerm: buildOfficeMetricSeries(extractHistoricalPoints(nearTermDashboard.trend.performance, metric), metricForecast.daily),
              longTerm: buildOfficeMetricSeries(extractHistoricalPoints(longTermDashboard.trend.performance, metric), metricForecast.monthly),
              peakMonth: findPeakForecastMonth(metricForecast.monthly),
            };
            return acc;
          },
          {} as Record<(typeof METRICS)[number], ForecastMetricData>,
        )
      : null;

  return (
    <div>
      <div className={styles.header}>
        <Title level={4}>{forecast?.office.name ?? t("dashboard.office.loadingOffice")}</Title>
      </div>

      {isError && <Alert type="error" showIcon message={t("forecasts.loadError")} className={styles.alert} />}

      <Spin spinning={isLoading}>
        {dataByMetric && forecast && (
          <ForecastMetricTabs
            clientsCount={dataByMetric.clientsCount}
            revenue={dataByMetric.revenue}
            opsCount={dataByMetric.opsCount}
            predictedChangeSignals={forecast.predictedChangeSignals}
            activeKey={activeMetric}
            onActiveKeyChange={(key) => setActiveMetric(key as (typeof METRICS)[number])}
          />
        )}
      </Spin>

      {forecast && (
        <InsightBubble
          officeId={officeId}
          metric={METRIC_ENUM[activeMetric]}
          metricLabel={t(`dashboard.office.statCards.${activeMetric}`)}
          changePercent={forecast.predictedChangeSignals[activeMetric].changePercent}
          insight={insights?.insights[activeMetric]}
        />
      )}
    </div>
  );
}
