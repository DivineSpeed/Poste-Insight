import { Segmented, Table, Typography } from "antd";
import type { TableProps } from "antd";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { PredictedChangeRankingRow } from "../../api/forecasts.api";
import { currencyFormatter, percentFormatter } from "../../lib/formatters";
import styles from "./RevenueChangeLeaderboard.module.css";

const { Text } = Typography;

interface RevenueChangeLeaderboardProps {
  ranking: PredictedChangeRankingRow[];
  onSelectOffice: (officeId: string) => void;
}

const LEADERBOARD_SIZE = 10;

type LeaderboardMode = "growth" | "decline";

// Revenue tab's leaderboard (Phase 3C, live feedback: "a leaderboard table
// for the top 10 predicted revenue growth and another for the top 10
// predicted revenue drop... best and worse predictions") — one table with
// a toggle, not two separate tables, per the confirmed design. `ranking`
// arrives pre-sorted descending by changePercent (metrics.service.ts's
// computePredictedChangeRanking); growth mode reads its head, decline mode
// reads its tail reversed (worst first). Row click drills into that
// office's own forecast view — same role as OfficeRankingTable's row
// click, network view only (module D has no ranking table of its own to
// reuse, see NetworkForecastView's office-picker comment).
export function RevenueChangeLeaderboard({ ranking, onSelectOffice }: RevenueChangeLeaderboardProps) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<LeaderboardMode>("growth");

  const rows = mode === "growth" ? ranking.slice(0, LEADERBOARD_SIZE) : [...ranking].slice(-LEADERBOARD_SIZE).reverse();

  const columns: TableProps<PredictedChangeRankingRow>["columns"] = [
    {
      title: t("dashboard.network.ranking.columns.office"),
      dataIndex: "officeName",
      key: "officeName",
      render: (officeName: string, record) => (
        <>
          {officeName}
          {record.region && <span className={styles.region}> · {record.region}</span>}
        </>
      ),
    },
    {
      title: t("forecasts.leaderboard.predictedColumn"),
      dataIndex: "predictedValue",
      key: "predictedValue",
      align: "right",
      render: (value: number) => currencyFormatter(value),
    },
    {
      title: t("forecasts.leaderboard.changeColumn"),
      dataIndex: "changePercent",
      key: "changePercent",
      align: "right",
      render: (value: number | null) =>
        value === null ? "—" : <Text type={value >= 0 ? "success" : "danger"}>{percentFormatter(value)}</Text>,
    },
  ];

  return (
    <div>
      <div className={styles.toolbar}>
        <Segmented<LeaderboardMode>
          value={mode}
          onChange={setMode}
          options={[
            { label: t("forecasts.leaderboard.growth"), value: "growth" },
            { label: t("forecasts.leaderboard.decline"), value: "decline" },
          ]}
        />
      </div>
      <Table<PredictedChangeRankingRow>
        rowKey="officeId"
        dataSource={rows}
        columns={columns}
        pagination={false}
        onRow={(record) => ({ onClick: () => onSelectOffice(record.officeId), className: styles.clickableRow })}
      />
    </div>
  );
}
