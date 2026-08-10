import { useTranslation } from "react-i18next";
import type { Granularity, PerformancePoint, QosPoint } from "../../api/dashboard.api";
import { TrendChart } from "./TrendChart";
import type { TrendChartPoint } from "./TrendChart";
import styles from "./TrendChartsSection.module.css";

const numberFormatter = (value: number) => value.toLocaleString("fr-FR", { maximumFractionDigits: 0 });
const minutesFormatter = (value: number) => `${value.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} min`;
const percentFormatter = (value: number) => `${value.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`;

function toPoints<T extends { periodStart: string }, K extends keyof T>(rows: T[], key: K): TrendChartPoint[] {
  return rows.map((row) => ({ periodStart: row.periodStart, value: row[key] as unknown as number | null }));
}

const PERFORMANCE_CHARTS = [
  { key: "clientsCount", titleKey: "dashboard.office.charts.clientsCount", formatter: numberFormatter },
  { key: "opsCount", titleKey: "dashboard.office.charts.opsCount", formatter: numberFormatter },
  { key: "revenue", titleKey: "dashboard.office.charts.revenue", formatter: numberFormatter },
] as const;

const QOS_CHARTS = [
  { key: "avgWaitTimeMin", titleKey: "dashboard.office.charts.avgWaitTimeMin", formatter: minutesFormatter },
  { key: "avgProcessingTimeMin", titleKey: "dashboard.office.charts.avgProcessingTimeMin", formatter: minutesFormatter },
  { key: "complaintRatePercent", titleKey: "dashboard.office.charts.complaintRatePercent", formatter: percentFormatter },
  { key: "delayRatePercent", titleKey: "dashboard.office.charts.delayRatePercent", formatter: percentFormatter },
  { key: "revenuePerClient", titleKey: "dashboard.office.charts.revenuePerClient", formatter: numberFormatter },
] as const;

interface PerformanceChartsGridProps {
  performance: PerformancePoint[];
  granularity: Granularity;
}

// One chart per metric, never merged — see TrendChart.tsx's own note on
// why. Each tab (Performance / Quality of Service, see OfficeDashboardView)
// gets the full page width now, not squeezed above/below stat cards, so
// the grid can afford wider columns than a shared-page layout would.
export function PerformanceChartsGrid({ performance, granularity }: PerformanceChartsGridProps) {
  const { t } = useTranslation();
  return (
    <div className={styles.chartGrid}>
      {PERFORMANCE_CHARTS.map((chart) => (
        <TrendChart
          key={chart.key}
          title={t(chart.titleKey)}
          data={toPoints(performance, chart.key)}
          granularity={granularity}
          valueFormatter={chart.formatter}
        />
      ))}
    </div>
  );
}

interface QosChartsGridProps {
  qualityOfService: QosPoint[];
  /** Same QoS core set as `qualityOfService`, computed network-wide (officeId: null) — overlaid as a second line on each chart. */
  networkAverage: QosPoint[];
  granularity: Granularity;
}

export function QosChartsGrid({ qualityOfService, networkAverage, granularity }: QosChartsGridProps) {
  const { t } = useTranslation();
  return (
    <div className={styles.chartGrid}>
      {QOS_CHARTS.map((chart) => (
        <TrendChart
          key={chart.key}
          title={t(chart.titleKey)}
          data={toPoints(qualityOfService, chart.key)}
          compareData={toPoints(networkAverage, chart.key)}
          granularity={granularity}
          valueFormatter={chart.formatter}
        />
      ))}
    </div>
  );
}
