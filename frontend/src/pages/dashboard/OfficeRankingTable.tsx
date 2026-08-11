import { Select, Table } from "antd";
import type { TableProps } from "antd";
import { useTranslation } from "react-i18next";
import type { RankingRow, RankingSortBy } from "../../api/dashboard.api";
import { currencyFormatter, numberFormatter } from "../../lib/formatters";
import styles from "./OfficeRankingTable.module.css";

const SORT_OPTIONS: { value: RankingSortBy; labelKey: string }[] = [
  { value: "revenue", labelKey: "dashboard.office.statCards.revenue" },
  { value: "clientsCount", labelKey: "dashboard.office.statCards.clientsCount" },
  { value: "opsCount", labelKey: "dashboard.office.statCards.opsCount" },
];

interface OfficeRankingTableProps {
  ranking: RankingRow[];
  sortBy: RankingSortBy;
  onSortByChange: (sortBy: RankingSortBy) => void;
  onSelectOffice: (officeId: string) => void;
  loading: boolean;
}

// modules.md's network-view ranking table — the whole (unpaginated,
// backend-sorted) office list for the period, one AntD Table page of 10 at
// a time client-side (no further data to fetch past what computeRanking
// already returned in one response). Clicking a row opens that office's own
// Office view (modules.md: "this is how an Admin reaches a single office's
// detail, not a filter dropdown") — the parent owns that navigation via
// onSelectOffice, this component stays presentational.
export function OfficeRankingTable({ ranking, sortBy, onSortByChange, onSelectOffice, loading }: OfficeRankingTableProps) {
  const { t } = useTranslation();

  const columns: TableProps<RankingRow>["columns"] = [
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
      title: t("dashboard.office.statCards.clientsCount"),
      dataIndex: "clientsCount",
      key: "clientsCount",
      align: "right",
      render: (value: number) => numberFormatter(value),
    },
    {
      title: t("dashboard.office.statCards.revenue"),
      dataIndex: "revenue",
      key: "revenue",
      align: "right",
      render: (value: number) => currencyFormatter(value),
    },
    {
      title: t("dashboard.office.statCards.opsCount"),
      dataIndex: "opsCount",
      key: "opsCount",
      align: "right",
      render: (value: number) => numberFormatter(value),
    },
  ];

  return (
    <div>
      <div className={styles.toolbar}>
        <Select<RankingSortBy>
          value={sortBy}
          className={styles.sortSelect}
          onChange={onSortByChange}
          options={SORT_OPTIONS.map((option) => ({ value: option.value, label: t("dashboard.network.ranking.sortByPrefix", { field: t(option.labelKey) }) }))}
        />
      </div>
      <Table<RankingRow>
        rowKey="officeId"
        loading={loading}
        dataSource={ranking}
        columns={columns}
        onRow={(record) => ({ onClick: () => onSelectOffice(record.officeId), className: styles.clickableRow })}
        pagination={{
          pageSize: 10,
          showSizeChanger: false,
          showTotal: (total, range) => t("common.paginationTotal", { from: range[0], to: range[1], total }),
        }}
      />
    </div>
  );
}
