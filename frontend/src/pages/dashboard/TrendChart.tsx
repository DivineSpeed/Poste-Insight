import ReactECharts from "echarts-for-react";
import { useTranslation } from "react-i18next";
import type { Granularity } from "../../api/dashboard.api";
import { formatShortDate } from "../../lib/formatDate";
import { BRAND_COLORS, NEUTRAL_COLORS } from "../../theme/tokens";
import styles from "./TrendChart.module.css";

export interface TrendChartPoint {
  periodStart: string;
  value: number | null;
}

interface TrendChartProps {
  title: string;
  data: TrendChartPoint[];
  granularity: Granularity;
  /** The QoS network-average overlay (metrics.service.ts's computeQosSeries called with officeId: null) — omitted on Performance charts, which have no network-wide equivalent (modules.md). */
  compareData?: TrendChartPoint[];
  valueFormatter?: (value: number) => string;
}

const defaultFormatter = (value: number) => value.toLocaleString("fr-FR", { maximumFractionDigits: 1 });

// One reusable chart per metric (no merging multiple metrics into one
// chart) — deliberate: modules.md's own Notes section rejected combining
// wait/processing time even as a single CSI input specifically because
// "combining them loses that distinction," and clients/ops/revenue are
// different units/scales entirely. Each metric keeps its own scale and its
// own chart.
export function TrendChart({ title, data, granularity, compareData, valueFormatter = defaultFormatter }: TrendChartProps) {
  const { t } = useTranslation();
  const compareLabel = t("dashboard.office.charts.networkAverage");

  const hasData = data.some((point) => point.value !== null);
  if (!hasData) {
    return (
      <div className={styles.card}>
        <div className={styles.title}>{title}</div>
        <div className={styles.emptyChart}>{t("dashboard.office.noData")}</div>
      </div>
    );
  }

  const option = {
    title: { text: title, textStyle: { fontSize: 14, fontWeight: 500 } },
    tooltip: {
      trigger: "axis",
      valueFormatter: (value: unknown) => (typeof value === "number" ? valueFormatter(value) : "—"),
    },
    legend: compareData ? { data: [title, compareLabel], bottom: 0, textStyle: { fontSize: 12 } } : undefined,
    grid: { left: 48, right: 16, top: 40, bottom: compareData ? 36 : 12, containLabel: false },
    xAxis: { type: "category", boundaryGap: false, data: data.map((point) => formatShortDate(point.periodStart, granularity)) },
    yAxis: { type: "value", axisLabel: { formatter: (value: number) => valueFormatter(value) } },
    series: [
      {
        name: title,
        type: "line",
        data: data.map((point) => point.value),
        smooth: true,
        showSymbol: data.length <= 31,
        color: BRAND_COLORS.navy,
      },
      ...(compareData
        ? [
            {
              name: compareLabel,
              type: "line",
              data: compareData.map((point) => point.value),
              smooth: true,
              showSymbol: false,
              color: NEUTRAL_COLORS.textMuted,
              lineStyle: { type: "dashed" as const },
            },
          ]
        : []),
    ],
  };

  return (
    <div className={styles.card}>
      <ReactECharts option={option} style={{ height: 340 }} notMerge />
    </div>
  );
}
