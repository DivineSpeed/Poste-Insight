import { Alert, DatePicker, Select, Space, Spin, Tabs, Typography } from "antd";
import dayjs from "dayjs";
import type { Dayjs } from "dayjs";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Granularity, RankingSortBy } from "../../api/dashboard.api";
import { useNetworkDashboard } from "../../hooks/useDashboard";
import { DataRefreshControl } from "./DataRefreshControl";
import { NetworkDeltasRow } from "./NetworkDeltasRow";
import { OfficeRankingTable } from "./OfficeRankingTable";
import { PerformanceChartsGrid, QosChartsGrid } from "./TrendChartsSection";
import styles from "./DashboardViewLayout.module.css";

const { RangePicker } = DatePicker;
const { Title } = Typography;

const DEFAULT_RANGE_DAYS = 30;

interface NetworkDashboardViewProps {
  onSelectOffice: (officeId: string) => void;
}

// Module C's network view (modules.md) — Admin's default landing. Same
// header shape (date range + granularity) as OfficeDashboardView, same
// 3-tab split for the same reason (Overview vs. Performance vs. Quality of
// Service each getting the full page rather than everything stacked), but
// Overview here carries the network-wide deltas + ranking table instead of
// stat cards + peak activity (neither CSI nor peak-activity generalize
// network-wide — see NetworkDeltas' own note and modules.md's peak-activity
// paragraph). Doesn't own office-drill-in navigation itself — reports the
// selection upward via onSelectOffice, so this stays a pure data view.
export function NetworkDashboardView({ onSelectOffice }: NetworkDashboardViewProps) {
  const { t } = useTranslation();
  const [range, setRange] = useState<[Dayjs, Dayjs]>([dayjs().subtract(DEFAULT_RANGE_DAYS - 1, "day"), dayjs()]);
  const [granularityOverride, setGranularityOverride] = useState<Granularity | undefined>(undefined);
  const [sortBy, setSortBy] = useState<RankingSortBy>("revenue");

  const { data, isLoading, isError } = useNetworkDashboard({
    from: range[0].format("YYYY-MM-DD"),
    to: range[1].format("YYYY-MM-DD"),
    granularity: granularityOverride,
    sortBy,
  });

  return (
    <div>
      <div className={styles.header}>
        <Title level={4}>{t("dashboard.network.title")}</Title>
        <Space wrap>
          <RangePicker
            value={range}
            allowClear={false}
            disabledDate={(date) => date.isAfter(dayjs(), "day")}
            onChange={(value) => {
              if (value?.[0] && value[1]) {
                setRange([value[0], value[1]]);
              }
            }}
          />
          <Select<Granularity | "auto">
            className={styles.granularitySelect}
            value={granularityOverride ?? "auto"}
            onChange={(value) => setGranularityOverride(value === "auto" ? undefined : value)}
            options={[
              { value: "auto", label: t("dashboard.office.filters.granularityAuto") },
              { value: "daily", label: t("dashboard.office.filters.granularityDaily") },
              { value: "monthly", label: t("dashboard.office.filters.granularityMonthly") },
              { value: "yearly", label: t("dashboard.office.filters.granularityYearly") },
            ]}
          />
        </Space>
      </div>

      {isError && <Alert type="error" showIcon message={t("dashboard.office.loadError")} className={styles.alert} />}

      <Spin spinning={isLoading}>
        {data && (
          <Tabs
            className={styles.tabs}
            tabBarExtraContent={<DataRefreshControl />}
            items={[
              {
                key: "overview",
                label: t("dashboard.office.tabs.overview"),
                children: (
                  <>
                    <NetworkDeltasRow deltas={data.deltas} previousPeriod={data.period.previous} />
                    <OfficeRankingTable ranking={data.ranking} sortBy={sortBy} onSortByChange={setSortBy} onSelectOffice={onSelectOffice} loading={isLoading} />
                  </>
                ),
              },
              {
                key: "performance",
                label: t("dashboard.office.tabs.performance"),
                children: <PerformanceChartsGrid performance={data.trend.performance} granularity={data.period.granularity} />,
              },
              {
                key: "qualityOfService",
                label: t("dashboard.office.tabs.qualityOfService"),
                children: <QosChartsGrid qualityOfService={data.trend.qualityOfService} granularity={data.period.granularity} />,
              },
            ]}
          />
        )}
      </Spin>
    </div>
  );
}
