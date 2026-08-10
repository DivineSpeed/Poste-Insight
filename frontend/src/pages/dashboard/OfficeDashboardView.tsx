import { Alert, DatePicker, Select, Space, Spin, Tabs, Typography } from "antd";
import dayjs from "dayjs";
import type { Dayjs } from "dayjs";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Granularity } from "../../api/dashboard.api";
import { useOfficeDashboard } from "../../hooks/useDashboard";
import { CsiStatCard } from "./CsiStatCard";
import { StatCardsRow } from "./StatCardsRow";
import { PerformanceChartsGrid, QosChartsGrid } from "./TrendChartsSection";
import styles from "./OfficeDashboardView.module.css";

const { RangePicker } = DatePicker;
const { Title } = Typography;

const DEFAULT_RANGE_DAYS = 30;

interface OfficeDashboardViewProps {
  officeId: string;
}

// Module C's shared "office view" — used both by an Office Manager for
// their own (locked) office and, from Phase 5, an Admin drilled in from the
// network view (same component either way, per modules.md). Three tabs
// (Overview / Performance / Quality of Service), each getting the full page
// rather than everything stacked in one long scroll — a deliberate revision
// after live review found the original single-scroll layout too cluttered,
// especially on the Quality of Service side (5 charts with a network-
// average overlay each). Overview is also where Phase 5's peak-activity
// chart lands (a quick-glance chart belongs next to the stat cards, not
// awkwardly below two unrelated tabs).
export function OfficeDashboardView({ officeId }: OfficeDashboardViewProps) {
  const { t } = useTranslation();
  const [range, setRange] = useState<[Dayjs, Dayjs]>([dayjs().subtract(DEFAULT_RANGE_DAYS - 1, "day"), dayjs()]);
  const [granularityOverride, setGranularityOverride] = useState<Granularity | undefined>(undefined);

  const { data, isLoading, isError } = useOfficeDashboard({
    officeId,
    from: range[0].format("YYYY-MM-DD"),
    to: range[1].format("YYYY-MM-DD"),
    granularity: granularityOverride,
  });

  return (
    <div>
      <div className={styles.header}>
        <Title level={4}>{data?.office.name ?? t("dashboard.office.loadingOffice")}</Title>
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
            items={[
              {
                key: "overview",
                label: t("dashboard.office.tabs.overview"),
                children: (
                  <>
                    <div className={styles.csiWrapper}>
                      <CsiStatCard statCard={data.statCards.csi} breakdown={data.csiBreakdown} />
                    </div>
                    <StatCardsRow statCards={data.statCards} />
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
                children: (
                  <QosChartsGrid
                    qualityOfService={data.trend.qualityOfService}
                    networkAverage={data.networkAverageTrend}
                    granularity={data.period.granularity}
                  />
                ),
              },
            ]}
          />
        )}
      </Spin>
    </div>
  );
}
