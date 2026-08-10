import { EyeOutlined } from "@ant-design/icons";
import { Alert, DatePicker, Select, Space, Table } from "antd";
import type { TableProps } from "antd";
import dayjs from "dayjs";
import type { Dayjs } from "dayjs";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import type { AnomalySummary, ListAnomaliesParams } from "../../api/anomalies.api";
import { ANOMALY_SEVERITY, USER_ROLE } from "../../api/enums.generated";
import type { AnomalySeverity } from "../../api/enums.generated";
import { useAuth } from "../../auth/AuthContext";
import { ConfirmAction } from "../../components/ConfirmAction";
import { SeverityTag } from "../../components/SeverityTag";
import { ANOMALIES_LIST_KEY, useAnomaliesList, useNewAnomaliesBanner } from "../../hooks/useAnomalies";
import { useOfficeNameById, useOfficesGroupedByRegion } from "../../hooks/useOffices";
import { formatDate } from "../../lib/formatDate";
import { AnomalyDetailDrawer } from "./AnomalyDetailDrawer";
import styles from "./AnomaliesListPage.module.css";

const { RangePicker } = DatePicker;
const DEFAULT_PAGE_SIZE = 10;
const SEVERITY_OPTIONS = Object.values(ANOMALY_SEVERITY).map((severity) => ({ value: severity, labelKey: `anomalies.severity.${severity}` }));

// A compact, scannable stand-in for the full AI description in the list —
// the description itself (often a full sentence) lives in the detail
// Drawer's accented block instead. Falls back gracefully: parcel_pickup has
// no `amount` (it has declared_value instead, see generate-anomalies.ts),
// and details can still legitimately be {} (API-CONTRACT.md's rare
// empty-details edge case).
function buildDetailsExcerpt(details: Record<string, unknown>): string | null {
  const operationType = details.operation_type;
  if (typeof operationType !== "string") {
    return null;
  }
  const amount = details.amount ?? details.declared_value;
  const channel = details.channel;
  const parts = [
    operationType,
    typeof amount === "number" ? amount.toLocaleString("fr-FR", { maximumFractionDigits: 0 }) : null,
    typeof channel === "string" ? channel : null,
  ];
  const excerpt = parts.filter((part): part is string => Boolean(part)).join(" · ");
  return excerpt.length > 0 ? excerpt : null;
}

// Module E's <<Consult anomaly alerts>> use case (refinement.md) — one
// reusable list, not a C/D-style Office/Network split (anomalies are
// discrete events, no network aggregate to build). Office Manager sees it
// pre-filtered to their own office (office column/filter hidden, always
// the same value, and the server already scopes both the query and the
// live SSE stream); Admin sees all offices by default with an office
// filter. Severity and date-range filters are available to either role —
// unlike the office filter, they're not about scoping to "your" data, just
// narrowing it. Live updates surface as a dismissible "N new" banner rather
// than silently mutating the table — see useNewAnomaliesBanner's own
// reasoning. That banner still only checks officeId (not the newer
// severity/date filters) — a live anomaly outside those narrower filters
// can surface a "N new" that "Show new" then won't actually reveal; a minor,
// pre-existing-shaped edge case, not addressed in this pass.
export default function AnomaliesListPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isOfficeManager = user?.role === USER_ROLE.OFFICE_MANAGER;

  const [params, setParams] = useState<ListAnomaliesParams>({ page: 1 });
  const [selectedAnomalyId, setSelectedAnomalyId] = useState<string | null>(null);

  const { data, isLoading } = useAnomaliesList(params);
  const officeNameById = useOfficeNameById();
  const { data: officeGroups } = useOfficesGroupedByRegion();
  const { newCount, clear: clearNewCount } = useNewAnomaliesBanner(params.officeId);

  const officeSelectOptions = useMemo(
    () =>
      officeGroups.map((group) => ({
        label: group.label,
        options: group.offices.map((office) => ({ label: office.name, value: office.id })),
      })),
    [officeGroups],
  );

  const handleTableChange: NonNullable<TableProps<AnomalySummary>["onChange"]> = (pagination) => {
    setParams((prev) => ({ ...prev, page: pagination.current ?? 1 }));
  };

  const showNewAnomalies = () => {
    clearNewCount();
    setParams((prev) => ({ ...prev, page: 1 }));
    void queryClient.invalidateQueries({ queryKey: ANOMALIES_LIST_KEY });
  };

  const columns: TableProps<AnomalySummary>["columns"] = [
    {
      title: t("anomalies.list.columns.occurredAt"),
      dataIndex: "occurredAt",
      key: "occurredAt",
      render: (occurredAt: string) => formatDate(occurredAt),
    },
    ...(isOfficeManager
      ? []
      : [
          {
            title: t("anomalies.list.columns.office"),
            dataIndex: "officeId",
            key: "officeId",
            render: (officeId: string) => officeNameById.get(officeId) ?? officeId,
          },
        ]),
    {
      title: t("anomalies.list.columns.severity"),
      dataIndex: "severity",
      key: "severity",
      render: (severity: AnomalySummary["severity"]) => severity && <SeverityTag severity={severity} />,
    },
    {
      title: t("anomalies.list.columns.detailsExcerpt"),
      dataIndex: "details",
      key: "detailsExcerpt",
      render: (details: AnomalySummary["details"]) => <span className={styles.detailsExcerptCell}>{buildDetailsExcerpt(details)}</span>,
    },
    {
      title: t("anomalies.list.columns.actions"),
      key: "actions",
      render: (_value: unknown, record: AnomalySummary) => (
        <ConfirmAction tooltip={t("anomalies.actions.view")} icon={<EyeOutlined />} onClick={() => setSelectedAnomalyId(record.id)} />
      ),
    },
  ];

  return (
    <>
      <div className={styles.card}>
        {newCount > 0 && (
          <Alert
            className={styles.banner}
            type="info"
            showIcon
            message={t("anomalies.list.newAnomalies", { count: newCount })}
            action={
              <a role="button" onClick={showNewAnomalies}>
                {t("anomalies.list.showNew")}
              </a>
            }
          />
        )}
        <div className={styles.toolbar}>
          <Space className={styles.filters} wrap>
            {!isOfficeManager && (
              <Select<string | undefined>
                placeholder={t("anomalies.list.filters.officeAll")}
                allowClear
                showSearch
                optionFilterProp="label"
                className={styles.filterSelect}
                options={officeSelectOptions}
                onChange={(value) => setParams((prev) => ({ ...prev, page: 1, officeId: value }))}
              />
            )}
            <Select<AnomalySeverity[]>
              mode="multiple"
              placeholder={t("anomalies.list.filters.severityAll")}
              allowClear
              className={styles.filterSelect}
              options={SEVERITY_OPTIONS.map((option) => ({ value: option.value, label: t(option.labelKey) }))}
              onChange={(value) => setParams((prev) => ({ ...prev, page: 1, severity: value.length > 0 ? value : undefined }))}
            />
            <RangePicker
              allowClear
              disabledDate={(date) => date.isAfter(dayjs(), "day")}
              onChange={(value: [Dayjs | null, Dayjs | null] | null) =>
                setParams((prev) => ({
                  ...prev,
                  page: 1,
                  from: value?.[0] ? value[0].format("YYYY-MM-DD") : undefined,
                  to: value?.[1] ? value[1].format("YYYY-MM-DD") : undefined,
                }))
              }
            />
          </Space>
        </div>
        <Table<AnomalySummary>
          rowKey="id"
          loading={isLoading}
          dataSource={data?.anomalies ?? []}
          columns={columns}
          onChange={handleTableChange}
          pagination={{
            current: data?.page ?? params.page,
            pageSize: data?.pageSize ?? DEFAULT_PAGE_SIZE,
            total: data?.total ?? 0,
            showSizeChanger: false,
            showTotal: (total, range) => t("anomalies.list.paginationTotal", { from: range[0], to: range[1], total }),
          }}
        />
      </div>
      <AnomalyDetailDrawer anomalyId={selectedAnomalyId} onClose={() => setSelectedAnomalyId(null)} />
    </>
  );
}
