import { BarChartOutlined, CalendarOutlined } from "@ant-design/icons";
import ReactECharts from "echarts-for-react";
import { useTranslation } from "react-i18next";
import type { PeakActivityPoint } from "../../api/dashboard.api";
import { InfoTooltipIcon } from "../../components/InfoTooltipIcon";
import { numberFormatter } from "../../lib/formatters";
import { BRAND_COLORS, NEUTRAL_COLORS } from "../../theme/tokens";
import styles from "./ChartCard.module.css";
import tooltipStyles from "./PeakActivityChart.module.css";

interface PeakActivityChartProps {
  data: PeakActivityPoint[];
}

// Day-of-week bar chart (modules.md/metrics.service.ts's computePeakActivity)
// — KpiSnapshot never holds hourly rows, so the hourly-heatmap path
// API-CONTRACT.md/modules.md describe can never actually be fed by this
// cache. A "which days run busiest" quick-glance read, not a trend over
// time like TrendChart's line charts, so it gets its own simpler chart
// shape rather than reusing TrendChart. dayOfWeek is 0 = Sunday .. 6 =
// Saturday (Postgres's own EXTRACT(DOW ...) numbering, see
// PeakActivityPoint) — days[] is indexed the same way, not reordered to a
// Monday-first week, so no remapping is needed between the two. The title
// renders as a real DOM element (not ECharts' own canvas-drawn title, unlike
// TrendChart) so InfoTooltipIcon has something to anchor next to in both the
// empty and real-data branches alike.
export function PeakActivityChart({ data }: PeakActivityChartProps) {
  const { t } = useTranslation();
  const title = t("dashboard.office.peakActivity.title");
  const tooltipAriaLabel = t("dashboard.office.peakActivity.tooltipAriaLabel");
  const days = t("dashboard.office.peakActivity.days", { returnObjects: true }) as string[];

  // Mirrors CsiStatCard's own tooltip shape exactly (intro line + an
  // icon-labeled list) — a dense paragraph reads badly in a tooltip, the
  // same complaint already raised and fixed once for CsiStatCard's.
  const infoTooltip = (
    <div>
      <div>{t("dashboard.office.peakActivity.tooltipIntro")}</div>
      <ul className={tooltipStyles.tooltipList}>
        <li>
          <BarChartOutlined /> {t("dashboard.office.peakActivity.tooltipWhat")}
        </li>
        <li>
          <CalendarOutlined /> {t("dashboard.office.peakActivity.tooltipScope")}
        </li>
      </ul>
    </div>
  );

  if (data.length === 0) {
    return (
      <div className={styles.card}>
        <InfoTooltipIcon tooltip={infoTooltip} ariaLabel={tooltipAriaLabel} />
        <div className={styles.title}>{title}</div>
        <div className={styles.emptyChart}>{t("dashboard.office.noData")}</div>
      </div>
    );
  }

  const opsCountByDay = new Map(data.map((point) => [point.dayOfWeek, point.opsCount]));
  const values = days.map((_, dayOfWeek) => opsCountByDay.get(dayOfWeek) ?? null);
  // At least one non-null value is guaranteed here — data.length > 0 and
  // every PeakActivityPoint carries a real opsCount (never null itself).
  const maxValue = Math.max(...values.filter((value): value is number => value !== null));

  const option = {
    tooltip: {
      trigger: "item",
      valueFormatter: (value: unknown) => (typeof value === "number" ? numberFormatter(value) : "—"),
    },
    grid: { left: 48, right: 16, top: 16, bottom: 24, containLabel: false },
    xAxis: { type: "category", data: days },
    yAxis: { type: "value", axisLabel: { formatter: (value: number) => numberFormatter(value) } },
    series: [
      {
        type: "bar",
        barMaxWidth: 24,
        // Emphasis, not a value ramp: the single busiest day keeps the
        // series' own brand-navy color, every other bar is de-emphasized to
        // the same muted gray TrendChart's network-average line already
        // uses — "highlight one, gray the rest" rather than shading every
        // bar darker-where-bigger (which would double-encode magnitude,
        // already shown by bar height, as color too).
        data: values.map((value) => ({
          value,
          itemStyle: {
            color: value === maxValue ? BRAND_COLORS.navy : NEUTRAL_COLORS.textMuted,
            borderRadius: [4, 4, 0, 0],
          },
          label:
            value === maxValue
              ? {
                  show: true,
                  position: "top" as const,
                  color: NEUTRAL_COLORS.textSecondary,
                  fontSize: 12,
                  formatter: () => numberFormatter(value ?? 0),
                }
              : undefined,
        })),
      },
    ],
  };

  return (
    <div className={styles.card}>
      <InfoTooltipIcon tooltip={infoTooltip} ariaLabel={tooltipAriaLabel} />
      <div className={styles.title}>{title}</div>
      <ReactECharts option={option} style={{ height: 340 }} notMerge />
    </div>
  );
}
