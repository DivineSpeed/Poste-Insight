import { Alert, Select, Space, Spin, Typography } from "antd";
import dayjs from "dayjs";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { DataRefreshControl } from "../dashboard/DataRefreshControl";
import { useNetworkDashboard } from "../../hooks/useDashboard";
import { useNetworkForecast } from "../../hooks/useForecasts";
import { useOfficesGroupedByRegion } from "../../hooks/useOffices";
import { buildNetworkMetricSeries, extractHistoricalPoints, findPeakForecastMonth, FORECAST_LONG_TERM_HISTORY_MONTHS, FORECAST_NEAR_TERM_HISTORY_DAYS } from "./buildForecastSeries";
import { ForecastMetricTabs } from "./ForecastMetricTabs";
import type { ForecastMetricData } from "./ForecastMetricTabs";
import layoutStyles from "../dashboard/DashboardViewLayout.module.css";
import styles from "./NetworkForecastView.module.css";

const { Title } = Typography;

interface NetworkForecastViewProps {
  onSelectOffice: (officeId: string) => void;
}

const METRICS = ["clientsCount", "revenue", "opsCount"] as const;

// Module D's network view (modules.md) — Administrator's default landing.
// Network-wide summed forecast trend per metric, no confidence band (module
// D: "individual per-office bands aren't meaningfully summable"). Same
// near-term/long-term two-chart split as OfficeForecastView (Phase 3B).
// Unlike module C's network dashboard, there's no ranking table to click
// into a specific office from — module D never mentions one for forecasts
// — so drill-in here is a plain office picker instead, same role as
// OfficeRankingTable's row click, just a Select since there's no table.
export function NetworkForecastView({ onSelectOffice }: NetworkForecastViewProps) {
  const { t } = useTranslation();
  const today = dayjs();

  const nearTermFrom = today.subtract(FORECAST_NEAR_TERM_HISTORY_DAYS - 1, "day").format("YYYY-MM-DD");
  const longTermFrom = today.subtract(FORECAST_LONG_TERM_HISTORY_MONTHS, "month").format("YYYY-MM-DD");
  const to = today.format("YYYY-MM-DD");

  const { data: nearTermDashboard, isLoading: isNearTermLoading, isError: isNearTermError } = useNetworkDashboard({
    from: nearTermFrom,
    to,
    granularity: "daily",
  });
  const { data: longTermDashboard, isLoading: isLongTermLoading, isError: isLongTermError } = useNetworkDashboard({
    from: longTermFrom,
    to,
    granularity: "monthly",
  });
  const { data: forecast, isLoading: isForecastLoading, isError: isForecastError } = useNetworkForecast();
  const { data: officeGroups } = useOfficesGroupedByRegion();

  const isLoading = isNearTermLoading || isLongTermLoading || isForecastLoading;
  const isError = isNearTermError || isLongTermError || isForecastError;

  const officeSelectOptions = useMemo(
    () => officeGroups.map((group) => ({ label: group.label, options: group.offices.map((office) => ({ label: office.name, value: office.id })) })),
    [officeGroups],
  );

  const dataByMetric =
    nearTermDashboard && longTermDashboard && forecast
      ? METRICS.reduce(
          (acc, metric) => {
            const metricForecast = forecast.forecast[metric];
            acc[metric] = {
              nearTerm: buildNetworkMetricSeries(extractHistoricalPoints(nearTermDashboard.trend.performance, metric), metricForecast.daily),
              longTerm: buildNetworkMetricSeries(extractHistoricalPoints(longTermDashboard.trend.performance, metric), metricForecast.monthly),
              peakMonth: findPeakForecastMonth(metricForecast.monthly),
            };
            return acc;
          },
          {} as Record<(typeof METRICS)[number], ForecastMetricData>,
        )
      : null;

  return (
    <div>
      <div className={layoutStyles.header}>
        <Title level={4}>{t("dashboard.network.title")}</Title>
        <Space wrap>
          <Select<string>
            placeholder={t("forecasts.network.selectOffice")}
            showSearch
            optionFilterProp="label"
            className={styles.officeSelect}
            options={officeSelectOptions}
            onChange={onSelectOffice}
          />
        </Space>
      </div>

      {isError && <Alert type="error" showIcon message={t("forecasts.loadError")} className={layoutStyles.alert} />}

      <Spin spinning={isLoading}>
        {dataByMetric && forecast && (
          <ForecastMetricTabs
            clientsCount={dataByMetric.clientsCount}
            revenue={dataByMetric.revenue}
            opsCount={dataByMetric.opsCount}
            predictedChangeSignals={forecast.predictedChangeSignals}
            revenueChangeLeaderboard={{ ranking: forecast.revenueChangeRanking, onSelectOffice }}
            tabBarExtraContent={<DataRefreshControl />}
          />
        )}
      </Spin>
    </div>
  );
}
