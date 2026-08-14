import { Tabs } from "antd";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { PredictedChangeRankingRow, PredictedChangeSignals } from "../../api/forecasts.api";
import { currencyFormatter, numberFormatter } from "../../lib/formatters";
import type { MergedForecastSeries, PeakForecastPoint } from "./buildForecastSeries";
import { ForecastMetricPanel } from "./ForecastMetricPanel";
import { RevenueChangeLeaderboard } from "./RevenueChangeLeaderboard";
import { SPACING } from "../../theme/tokens";

export interface ForecastMetricData {
  nearTerm: MergedForecastSeries;
  longTerm: MergedForecastSeries;
  peakMonth: PeakForecastPoint | null;
}

interface ForecastMetricTabsProps {
  clientsCount: ForecastMetricData;
  revenue: ForecastMetricData;
  opsCount: ForecastMetricData;
  predictedChangeSignals: PredictedChangeSignals;
  /** Network view only (module D has no per-office leaderboard concept for
   * a single office) — both present together or neither, since the
   * leaderboard needs somewhere to drill into. */
  revenueChangeLeaderboard?: { ranking: PredictedChangeRankingRow[]; onSelectOffice: (officeId: string) => void };
  /** DataRefreshControl on the network view only — same tab-bar-row
   * placement NetworkDashboardView already uses for its own copy of this
   * control, not a header row (Phase 3C correction). */
  tabBarExtraContent?: ReactNode;
  /** Office view only (Phase 5) — lets OfficeForecastView track which
   * metric tab is active so InsightBubble's content can follow it. Both
   * omitted (network view) falls back to Tabs' own uncontrolled state,
   * unchanged from before this prop existed. */
  activeKey?: string;
  onActiveKeyChange?: (key: string) => void;
}

// modules.md module D: "one tab per metric, not just one chart per metric"
// — Clients/Revenue/Ops Volume each get their own tab, each rendering the
// full ForecastMetricPanel (stat cards row + near-term + long-term
// charts). Shared by both the office and network views — same component
// either way; the network view's MergedForecastSeries values simply come
// back undefined where there's no confidence band at that level
// (ForecastChart already handles that). The Revenue tab's leaderboard and
// tabBarExtraContent are the two genuinely network-only additions
// (Phase 3C) — optional props rather than a separate "network mode"
// component, since everything else here is identical either way. Tab
// labels reuse dashboard.office.statCards' existing i18n keys — same
// metric names, no reason for a second near-duplicate copy.
export function ForecastMetricTabs({
  clientsCount,
  revenue,
  opsCount,
  predictedChangeSignals,
  revenueChangeLeaderboard,
  tabBarExtraContent,
  activeKey,
  onActiveKeyChange,
}: ForecastMetricTabsProps) {
  const { t } = useTranslation();

  return (
    <Tabs
      tabBarExtraContent={tabBarExtraContent}
      activeKey={activeKey}
      onChange={onActiveKeyChange}
      items={[
        {
          key: "clientsCount",
          label: t("dashboard.office.statCards.clientsCount"),
          children: (
            <ForecastMetricPanel
              title={t("dashboard.office.statCards.clientsCount")}
              signal={predictedChangeSignals.clientsCount}
              peakMonth={clientsCount.peakMonth}
              nearTermSeries={clientsCount.nearTerm}
              longTermSeries={clientsCount.longTerm}
              valueFormatter={numberFormatter}
            />
          ),
        },
        {
          key: "revenue",
          label: t("dashboard.office.statCards.revenue"),
          children: (
            <>
              <ForecastMetricPanel
                title={t("dashboard.office.statCards.revenue")}
                signal={predictedChangeSignals.revenue}
                peakMonth={revenue.peakMonth}
                nearTermSeries={revenue.nearTerm}
                longTermSeries={revenue.longTerm}
                valueFormatter={currencyFormatter}
              />
              {revenueChangeLeaderboard && (
                <div style={{ marginTop: SPACING.md }}>
                  <RevenueChangeLeaderboard
                    ranking={revenueChangeLeaderboard.ranking}
                    onSelectOffice={revenueChangeLeaderboard.onSelectOffice}
                  />
                </div>
              )}
            </>
          ),
        },
        {
          key: "opsCount",
          label: t("dashboard.office.statCards.opsCount"),
          children: (
            <ForecastMetricPanel
              title={t("dashboard.office.statCards.opsCount")}
              signal={predictedChangeSignals.opsCount}
              peakMonth={opsCount.peakMonth}
              nearTermSeries={opsCount.nearTerm}
              longTermSeries={opsCount.longTerm}
              valueFormatter={numberFormatter}
            />
          ),
        },
      ]}
    />
  );
}
