import { EditOutlined } from "@ant-design/icons";
import { Alert, App as AntdApp, Badge, Button, Drawer, Form, List, Space, Spin, Tabs, Tag, Typography } from "antd";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ApiClientError } from "../../api/http.types";
import type { ErrorCode } from "../../api/errorCodes.generated";
import type { EditUserInput } from "../../api/users.api";
import { useMutationErrorToast } from "../../hooks/useMutationErrorToast";
import { useOfficeNameById } from "../../hooks/useOffices";
import { useEditUser, useResetUserPassword, useUser } from "../../hooks/useUsers";
import { getErrorMessage } from "../../lib/errorMessage";
import { formatDate } from "../../lib/formatDate";
import { UserFormFields } from "./UserFormFields";
import styles from "./UserDetailDrawer.module.css";

const { Title, Text } = Typography;

const OFFICE_FIELD_ERROR_CODES = new Set<ErrorCode>(["OFFICE_REQUIRED", "OFFICE_NOT_ALLOWED_FOR_ADMIN", "OFFICE_NOT_FOUND"]);

interface UserDetailDrawerProps {
  userId: string | null;
  onClose: () => void;
}

// The <<Manage users>> use case's `View user detail`/`Edit`/`Reset password`
// actions (sprint-1/sequence/sequence.md) — implemented as a Drawer over
// UsersListPage via local component state, not a routed page. See
// changelog.md for why: the list's own search/filter/sort/pagination state
// isn't URL-synced either, so a route-backed drawer would only
// half-restore state on refresh (right user, wrong list view) — not a real
// win for the added routing complexity. Edit is an in-place view/edit
// toggle here, not a separate form/page — folds class.md's UserFormPage
// "edit" half into this boundary instead of UserFormPage (which now only
// covers create, see CreateUserModal).
export function UserDetailDrawer({ userId, onClose }: UserDetailDrawerProps) {
  const { t } = useTranslation();

  return (
    <Drawer open={userId !== null} onClose={onClose} width={480} title={t("users.detail.title")} destroyOnHidden>
      {/* key={userId}: forces a fresh DrawerBody instance (fresh `editing`/
      form state) per selected user instead of reusing one across
      selections — React's own recommended fix, not a manual reset effect. */}
      {userId && <DrawerBody key={userId} userId={userId} />}
    </Drawer>
  );
}

function DrawerBody({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const { message } = AntdApp.useApp();
  const onMutationError = useMutationErrorToast();
  const { data, isLoading } = useUser(userId);
  const officeNameById = useOfficeNameById();
  const [editing, setEditing] = useState(false);
  const [form] = Form.useForm<EditUserInput>();

  const editMutation = useEditUser(userId);
  const resetPasswordMutation = useResetUserPassword();

  if (isLoading || !data) {
    return (
      <div className={styles.loading}>
        <Spin />
      </div>
    );
  }

  const { user, activityLog } = data;

  function startEditing() {
    form.setFieldsValue({ fullName: user.fullName, role: user.role, officeId: user.officeId ?? undefined });
    setEditing(true);
  }

  function handleSave(values: EditUserInput) {
    editMutation.mutate(values, {
      onSuccess: () => {
        setEditing(false);
        void message.success(t("users.detail.saveSuccess"));
      },
      onError: (error) => {
        if (error instanceof ApiClientError && OFFICE_FIELD_ERROR_CODES.has(error.code)) {
          form.setFields([{ name: "officeId", errors: [getErrorMessage(error.code, t)] }]);
        }
      },
    });
  }

  function handleRegeneratePassword() {
    resetPasswordMutation.mutate(userId, {
      onSuccess: () => void message.success(t("users.detail.resetPasswordSuccess")),
      onError: onMutationError,
    });
  }

  const editError = editMutation.error;
  const showEditAlert =
    editMutation.isError && !(editError instanceof ApiClientError && OFFICE_FIELD_ERROR_CODES.has(editError.code));

  return (
    <>
      <div className={styles.header}>
        <Title level={4}>{user.fullName}</Title>
        <Text type="secondary">{user.email}</Text>
        <Tag>{t(`users.role.${user.role}`)}</Tag>
      </div>
      <Tabs
        items={[
          {
            key: "profile",
            label: t("users.detail.tabProfile"),
            children: editing ? (
              <Form form={form} layout="vertical" onFinish={handleSave} disabled={editMutation.isPending}>
                {showEditAlert && (
                  <Alert
                    type="error"
                    showIcon
                    className={styles.alert}
                    message={
                      editError instanceof ApiClientError ? getErrorMessage(editError.code, t) : t("errors.INTERNAL_ERROR")
                    }
                  />
                )}
                <UserFormFields
                  form={form}
                  mode="edit"
                  email={user.email}
                  onRegeneratePassword={handleRegeneratePassword}
                  regeneratingPassword={resetPasswordMutation.isPending}
                />
                <Space>
                  <Button type="primary" htmlType="submit" loading={editMutation.isPending}>
                    {t("users.detail.saveButton")}
                  </Button>
                  <Button onClick={() => setEditing(false)} disabled={editMutation.isPending}>
                    {t("users.detail.cancelButton")}
                  </Button>
                </Space>
              </Form>
            ) : (
              // "show all the details" — the full field set, not just
              // status/office; email/password render locked (no action
              // here) since actions live in edit mode now, not the view.
              <div className={styles.profileView}>
                <div className={styles.profileRow}>
                  <span className={styles.profileLabel}>{t("users.form.email")}</span>
                  <span>{user.email}</span>
                </div>
                <div className={styles.profileRow}>
                  <span className={styles.profileLabel}>{t("users.form.password")}</span>
                  <span>••••••••</span>
                </div>
                <div className={styles.profileRow}>
                  <span className={styles.profileLabel}>{t("users.list.columns.status")}</span>
                  <Badge
                    status={user.isActive ? "success" : "default"}
                    text={t(user.isActive ? "users.status.active" : "users.status.inactive")}
                  />
                </div>
                <div className={styles.profileRow}>
                  <span className={styles.profileLabel}>{t("users.list.columns.office")}</span>
                  <span>
                    {user.officeId ? (officeNameById.get(user.officeId) ?? user.officeId) : t("users.list.noOffice")}
                  </span>
                </div>
                {user.passwordResetRequested && <Tag color="gold">{t("users.list.passwordResetBadge")}</Tag>}
                <Button icon={<EditOutlined />} onClick={startEditing} className={styles.profileActions}>
                  {t("users.detail.editButton")}
                </Button>
              </div>
            ),
          },
          {
            key: "activity",
            label: t("users.detail.tabActivity"),
            children:
              activityLog.length > 0 ? (
                <List
                  dataSource={activityLog}
                  renderItem={(entry) => (
                    <List.Item>
                      <Space>
                        <Tag>{t(`users.activityLog.${entry.eventType}`)}</Tag>
                        <span>{formatDate(entry.occurredAt)}</span>
                      </Space>
                    </List.Item>
                  )}
                />
              ) : (
                <Text type="secondary">{t("users.detail.noActivity")}</Text>
              ),
          },
        ]}
      />
    </>
  );
}
