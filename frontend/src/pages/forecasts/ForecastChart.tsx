import { AreaChartOutlined, HistoryOutlined, LineChartOutlined } from "@ant-design/icons";
import { Typography, theme } from "antd";
import ReactECharts from "echarts-for-react";
import { useTranslation } from "react-i18next";
import { InfoTooltipIcon } from "../../components/InfoTooltipIcon";
import { formatShortDate } from "../../lib/formatDate";
import { BRAND_COLORS, NEUTRAL_COLORS } from "../../theme/tokens";
import type { MergedForecastSeries } from "./buildForecastSeries";
import styles from "../dashboard/ChartCard.module.css";
import tooltipStyles from "./ForecastChart.module.css";

const { Text } = Typography;

interface ForecastChartProps {
  title: string;
  series: MergedForecastSeries;
  valueFormatter?: (value: number) => string;
}

const defaultFormatter = (value: number) => value.toLocaleString("fr-FR", { maximumFractionDigits: 1 });

const HISTORICAL_SERIES = "historical";
const FORECAST_SERIES = "forecast";
const CONFIDENCE_BASE_SERIES = "confidence-base";
const CONFIDENCE_WIDTH_SERIES = "confidence-width";

interface TooltipParam {
  seriesId?: string;
  seriesName?: string;
  marker?: string;
  dataIndex: number;
  value: unknown;
}

// Module D's historical + forecast overlay chart — one instance for the
// near-term (daily) chart, another for the long-term (monthly) chart, both
// built by the same component. Historical (solid navy) vs. forecast
// (AntD's own colorInfo — "this is analytical/predicted," read live via
// theme.useToken() rather than a hand-typed hex, same pattern
// ConfirmAction's Popconfirm icon already uses for colorError) — a real
// second color, not just a dash style: navy is reserved for "actual,"
// brand yellow never carries a semantic/state meaning (conventions.md),
// and the QoS charts' own gray-dashed already means "network average," so
// colorInfo is the one AntD semantic slot free for "this is a forecast."
// A vertical "today" marker (research-grounded: forecast dashboards
// consistently mark the history/forecast boundary explicitly, not just via
// line style) sits at the bridge point. The confidence band is the
// standard ECharts "stacked invisible base + visible area" technique: a
// silent base series at confidenceLow, then a stacked area series whose
// own value is the band's *width* (confidenceHigh − confidenceLow) —
// stacking makes the visible area sit exactly between the two real bounds.
// The tooltip builds its own content (rather than ECharts' default
// per-series list) specifically so it can show the real confidenceLow/High
// bounds — not the band's internal "width" plot value, and not silently
// hidden the way an earlier pass left it (Phase 3C fix: a hovering user
// could never actually see the numbers the shaded area represented).
// `formatShortDate(..., "daily")` is used uniformly across the whole axis
// even for a monthly-grain point (whose periodStart is a month's 1st) —
// reads fine either way ("01 sept"), and avoids a second per-point
// granularity-aware formatter for what both series would need anyway.
export function ForecastChart({ title, series, valueFormatter = defaultFormatter }: ForecastChartProps) {
  const { t } = useTranslation();
  const { token } = theme.useToken();

  const hasConfidenceField = series.confidenceLow !== undefined;
  const tooltipAriaLabel = t("forecasts.chart.tooltipAriaLabel");
  // Mirrors CsiStatCard's/PeakActivityChart's own tooltip shape exactly
  // (intro line + an icon-labeled list) — a dense paragraph reads badly in
  // a tooltip, the same complaint already raised and fixed once for
  // CsiStatCard's, re-raised here after the first pass repeated it.
  const infoTooltip = (
    <div>
      <div>{t("forecasts.chart.tooltipIntro")}</div>
      <ul className={tooltipStyles.tooltipList}>
        <li>
          <HistoryOutlined /> {t("forecasts.chart.tooltipHistorical")}
        </li>
        <li>
          <LineChartOutlined /> {t("forecasts.chart.tooltipForecast")}
        </li>
        {hasConfidenceField && (
          <li>
            <AreaChartOutlined /> {t("forecasts.chart.tooltipBand")}
          </li>
        )}
      </ul>
    </div>
  );

  const hasHistoricalData = series.historicalValues.some((value) => value !== null);
  if (!hasHistoricalData && !series.hasForecastData) {
    return (
      <div className={styles.card}>
        <InfoTooltipIcon tooltip={infoTooltip} ariaLabel={tooltipAriaLabel} />
        <div className={styles.title}>{title}</div>
        <div className={styles.emptyChart}>{t("forecasts.chart.noData")}</div>
      </div>
    );
  }

  const showNoConfidenceNote = hasConfidenceField && series.hasForecastData && !series.hasConfidenceData;
  const bandBase = series.confidenceLow;
  const bandWidth =
    series.confidenceLow && series.confidenceHigh
      ? series.confidenceLow.map((low, i) => {
          const high = series.confidenceHigh![i];
          return low !== null && high !== null ? high - low : null;
        })
      : undefined;

  const todayMarkLine =
    series.todayIndex !== null
      ? {
          silent: true,
          symbol: "none",
          animation: false,
          label: { formatter: t("forecasts.chart.today"), position: "insideEndTop" as const, color: NEUTRAL_COLORS.textMuted, fontSize: 11 },
          lineStyle: { color: NEUTRAL_COLORS.textMuted, type: "solid" as const },
          data: [{ xAxis: series.categories[series.todayIndex] }],
        }
      : undefined;

  const option = {
    tooltip: {
      trigger: "axis",
      formatter: (params: TooltipParam[]) => {
        const lines: string[] = [];
        for (const param of params) {
          if (param.seriesId === HISTORICAL_SERIES || param.seriesId === FORECAST_SERIES) {
            if (typeof param.value === "number") {
              lines.push(`${param.marker ?? ""}${param.seriesName ?? ""}: ${valueFormatter(param.value)}`);
            }
          }
        }
        const bandParam = params.find((param) => param.seriesId === CONFIDENCE_BASE_SERIES);
        if (bandBase && bandWidth && bandParam) {
          const low = bandBase[bandParam.dataIndex];
          const width = bandWidth[bandParam.dataIndex];
          if (low !== null && width !== null) {
            lines.push(`${t("forecasts.chart.confidenceBand")}: ${valueFormatter(low)} – ${valueFormatter(low + width)}`);
          }
        }
        return lines.join("<br/>");
      },
    },
    legend: { data: [t("forecasts.chart.historical"), t("forecasts.chart.forecast")], bottom: 4, textStyle: { fontSize: 12 } },
    grid: { left: 48, right: 16, top: 16, bottom: 52, containLabel: false },
    xAxis: { type: "category", boundaryGap: false, data: series.categories.map((value) => formatShortDate(value, "daily")) },
    yAxis: { type: "value", axisLabel: { formatter: (value: number) => valueFormatter(value) } },
    series: [
      {
        id: HISTORICAL_SERIES,
        name: t("forecasts.chart.historical"),
        type: "line",
        data: series.historicalValues,
        showSymbol: false,
        color: BRAND_COLORS.navy,
        markLine: todayMarkLine,
      },
      {
        id: FORECAST_SERIES,
        name: t("forecasts.chart.forecast"),
        type: "line",
        data: series.forecastValues,
        showSymbol: false,
        color: token.colorInfo,
        lineStyle: { type: "dashed" as const },
      },
      ...(bandBase && bandWidth
        ? [
            {
              id: CONFIDENCE_BASE_SERIES,
              name: "confidence-base",
              type: "line",
              data: bandBase,
              showSymbol: false,
              stack: "confidence-band",
              lineStyle: { opacity: 0 },
              silent: true,
            },
            {
              id: CONFIDENCE_WIDTH_SERIES,
              name: t("forecasts.chart.confidenceBand"),
              type: "line",
              data: bandWidth,
              showSymbol: false,
              stack: "confidence-band",
              lineStyle: { opacity: 0 },
              areaStyle: { color: token.colorInfo, opacity: 0.15 },
              silent: true,
              tooltip: { show: false },
            },
          ]
        : []),
    ],
  };

  return (
    <div className={styles.card}>
      <InfoTooltipIcon tooltip={infoTooltip} ariaLabel={tooltipAriaLabel} />
      <div className={styles.title}>
        {title}
        {showNoConfidenceNote && (
          <>
            {" "}
            <Text type="secondary" style={{ fontSize: 12, fontWeight: 400 }}>
              · {t("forecasts.chart.noConfidenceInterval")}
            </Text>
          </>
        )}
      </div>
      <ReactECharts option={option} style={{ height: 320 }} notMerge />
    </div>
  );
}
