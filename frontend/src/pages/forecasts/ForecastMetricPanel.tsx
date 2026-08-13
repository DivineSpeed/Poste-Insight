import { useTranslation } from "react-i18next";
import type { PredictedChangeSignal } from "../../api/forecasts.api";
import { SPACING } from "../../theme/tokens";
import type { MergedForecastSeries, PeakForecastPoint } from "./buildForecastSeries";
import { ForecastChart } from "./ForecastChart";
import { ForecastStatCardsRow } from "./ForecastStatCardsRow";

interface ForecastMetricPanelProps {
  title: string;
  signal: PredictedChangeSignal;
  peakMonth: PeakForecastPoint | null;
  nearTermSeries: MergedForecastSeries;
  longTermSeries: MergedForecastSeries;
  valueFormatter: (value: number) => string;
}

// One metric tab's full content (module D): the stat-cards row, then two
// charts leveraging both stored forecast grains instead of squeezing
// daily+monthly onto one line (Phase 3B, live feedback: "we have daily and
// monthly predictions for a year, you just made one chart") — a near-term
// daily-detail chart and a long-term monthly-trend chart, each balanced
// 1:1 against its own matching historical window
// (FORECAST_NEAR_TERM_HISTORY_DAYS / FORECAST_LONG_TERM_HISTORY_MONTHS in
// buildForecastSeries.ts).
export function ForecastMetricPanel({ title, signal, peakMonth, nearTermSeries, longTermSeries, valueFormatter }: ForecastMetricPanelProps) {
  const { t } = useTranslation();

  return (
    <div>
      <ForecastStatCardsRow signal={signal} peakMonth={peakMonth} valueFormatter={valueFormatter} />
      <ForecastChart title={t("forecasts.chart.nearTermTitle", { title })} series={nearTermSeries} valueFormatter={valueFormatter} />
      <div style={{ marginTop: SPACING.sm }}>
        <ForecastChart title={t("forecasts.chart.longTermTitle", { title })} series={longTermSeries} valueFormatter={valueFormatter} />
      </div>
    </div>
  );
}
