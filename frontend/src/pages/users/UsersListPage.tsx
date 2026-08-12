import { DeleteOutlined, EyeOutlined, LogoutOutlined } from "@ant-design/icons";
import { App as AntdApp, Button, Input, Select, Space, Switch, Table } from "antd";
import type { TableProps } from "antd";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { UserRole } from "../../api/enums.generated";
import { USER_ROLE } from "../../api/enums.generated";
import type { ListUsersParams, PublicUser } from "../../api/users.api";
import { useAuth } from "../../auth/AuthContext";
import { ConfirmAction } from "../../components/ConfirmAction";
import { PasswordResetIcon } from "../../components/PasswordResetIcon";
import { RoleTag } from "../../components/RoleTag";
import { useMutationErrorToast } from "../../hooks/useMutationErrorToast";
import { useOfficeNameById, useOfficesGroupedByRegion } from "../../hooks/useOffices";
import { useDeleteUser, useForceLogoutUser, useSetUserActive, useUsersList } from "../../hooks/useUsers";
import { CreateUserModal } from "./CreateUserModal";
import { UserDetailDrawer } from "./UserDetailDrawer";
import styles from "./UsersListPage.module.css";

const DEFAULT_PAGE_SIZE = 10;

type ActiveFilterValue = "true" | "false";

// The <<Manage users>> boundary class (list side) per sprint-1/class/class.md
// — search/filter/sort/pagination server-side (user.service.ts's listUsers),
// individual row actions per modules.md ("no bulk actions"). Edit and Reset
// password live on UserDetailDrawer instead (opened here via local state,
// not a route — see changelog.md); this page only exposes view (opens the
// drawer), deactivate/reactivate (an in-column Switch), force-logout, and
// delete directly. Create opens CreateUserModal, also local state.
export default function UsersListPage() {
  const { t } = useTranslation();
  const { message } = AntdApp.useApp();
  const { user: currentUser } = useAuth();
  const onMutationError = useMutationErrorToast();

  const [params, setParams] = useState<ListUsersParams>({ page: 1 });
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);

  const { data, isLoading } = useUsersList(params);
  const officeNameById = useOfficeNameById();
  const { data: officeGroups } = useOfficesGroupedByRegion();

  const officeSelectOptions = useMemo(
    () =>
      officeGroups.map((group) => ({
        label: group.label,
        options: group.offices.map((office) => ({ label: office.name, value: office.id })),
      })),
    [officeGroups],
  );

  const setActiveMutation = useSetUserActive();
  const forceLogoutMutation = useForceLogoutUser();
  const deleteMutation = useDeleteUser();

  const handleTableChange: NonNullable<TableProps<PublicUser>["onChange"]> = (pagination, _filters, sorter) => {
    const singleSorter = Array.isArray(sorter) ? sorter[0] : sorter;
    const sortBy = singleSorter?.field as ListUsersParams["sortBy"] | undefined;
    const sortOrder = singleSorter?.order === "ascend" ? "asc" : singleSorter?.order === "descend" ? "desc" : undefined;
    setParams((prev) => ({ ...prev, page: pagination.current ?? 1, sortBy, sortOrder }));
  };

  const columns: TableProps<PublicUser>["columns"] = [
    {
      title: t("users.list.columns.fullName"),
      dataIndex: "fullName",
      key: "fullName",
      sorter: true,
    },
    {
      title: t("users.list.columns.email"),
      dataIndex: "email",
      key: "email",
      sorter: true,
    },
    {
      title: t("users.list.columns.role"),
      dataIndex: "role",
      key: "role",
      sorter: true,
      render: (role: UserRole) => <RoleTag role={role} />,
    },
    {
      title: t("users.list.columns.office"),
      dataIndex: "officeId",
      key: "officeId",
      render: (officeId: string | null) => (officeId ? (officeNameById.get(officeId) ?? officeId) : t("users.list.noOffice")),
    },
    {
      title: t("users.list.columns.status"),
      dataIndex: "isActive",
      key: "isActive",
      sorter: true,
      render: (isActive: boolean, record: PublicUser) => {
        const isSelf = record.id === currentUser?.id;
        const isPendingThisRow = setActiveMutation.isPending && setActiveMutation.variables?.id === record.id;
        return (
          <Space size="small">
            <ConfirmAction
              tooltip={t(isActive ? "users.actions.deactivate" : "users.actions.reactivate")}
              disabled={isSelf}
              confirmTitle={t(isActive ? "users.actions.deactivateConfirm" : "users.actions.reactivateConfirm")}
              onConfirm={() =>
                setActiveMutation.mutate(
                  { id: record.id, input: { isActive: !isActive } },
                  {
                    onSuccess: () =>
                      void message.success(t(isActive ? "users.actions.deactivateSuccess" : "users.actions.reactivateSuccess")),
                    onError: onMutationError,
                  },
                )
              }
            >
              <Switch
                checked={isActive}
                disabled={isSelf}
                loading={isPendingThisRow}
                size="small"
                aria-label={t(isActive ? "users.actions.deactivate" : "users.actions.reactivate")}
              />
            </ConfirmAction>
            {record.passwordResetRequested && <PasswordResetIcon />}
          </Space>
        );
      },
    },
    {
      title: t("users.list.columns.actions"),
      key: "actions",
      render: (_value: unknown, record: PublicUser) => {
        const isSelf = record.id === currentUser?.id;
        return (
          <Space size="small">
            <ConfirmAction
              tooltip={t("users.actions.view")}
              icon={<EyeOutlined />}
              onClick={() => setSelectedUserId(record.id)}
            />
            <ConfirmAction
              tooltip={t("users.actions.forceLogout")}
              icon={<LogoutOutlined />}
              disabled={isSelf}
              confirmTitle={t("users.actions.forceLogoutConfirm")}
              onConfirm={() =>
                forceLogoutMutation.mutate(record.id, {
                  onSuccess: () => void message.success(t("users.actions.forceLogoutSuccess")),
                  onError: onMutationError,
                })
              }
            />
            <ConfirmAction
              tooltip={t("users.actions.delete")}
              icon={<DeleteOutlined />}
              danger
              disabled={isSelf}
              confirmTitle={t("users.actions.deleteConfirm")}
              onConfirm={() =>
                deleteMutation.mutate(record.id, {
                  onSuccess: () => void message.success(t("users.actions.deleteSuccess")),
                  onError: onMutationError,
                })
              }
            />
          </Space>
        );
      },
    },
  ];

  return (
    <>
      <div className={styles.card}>
        <div className={styles.toolbar}>
          <Space className={styles.filters} wrap>
            <Input.Search
              placeholder={t("users.list.searchPlaceholder")}
              allowClear
              onSearch={(value) => setParams((prev) => ({ ...prev, page: 1, search: value || undefined }))}
              className={styles.searchInput}
            />
            <Select<UserRole | undefined>
              placeholder={t("users.list.filters.roleAll")}
              allowClear
              className={styles.filterSelect}
              options={Object.values(USER_ROLE).map((role) => ({ label: t(`users.role.${role}`), value: role }))}
              onChange={(value) => setParams((prev) => ({ ...prev, page: 1, role: value }))}
            />
            <Select<string | undefined>
              placeholder={t("users.list.filters.officeAll")}
              allowClear
              showSearch
              optionFilterProp="label"
              className={styles.filterSelect}
              options={officeSelectOptions}
              onChange={(value) => setParams((prev) => ({ ...prev, page: 1, officeId: value }))}
            />
            <Select<ActiveFilterValue | undefined>
              placeholder={t("users.list.filters.statusAll")}
              allowClear
              className={styles.filterSelect}
              options={[
                { label: t("users.status.active"), value: "true" },
                { label: t("users.status.inactive"), value: "false" },
              ]}
              onChange={(value) =>
                setParams((prev) => ({ ...prev, page: 1, isActive: value === undefined ? undefined : value === "true" }))
              }
            />
          </Space>
          <Button type="primary" onClick={() => setCreateModalOpen(true)}>
            {t("users.list.createButton")}
          </Button>
        </div>
        <Table<PublicUser>
          rowKey="id"
          loading={isLoading}
          dataSource={data?.users ?? []}
          columns={columns}
          onChange={handleTableChange}
          pagination={{
            current: data?.page ?? params.page,
            pageSize: data?.pageSize ?? DEFAULT_PAGE_SIZE,
            total: data?.total ?? 0,
            showSizeChanger: false,
            showTotal: (total, range) => t("common.paginationTotal", { from: range[0], to: range[1], total }),
          }}
        />
      </div>
      <CreateUserModal open={createModalOpen} onClose={() => setCreateModalOpen(false)} />
      <UserDetailDrawer userId={selectedUserId} onClose={() => setSelectedUserId(null)} />
    </>
  );
}
