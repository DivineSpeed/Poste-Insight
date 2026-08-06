import { UserAddOutlined } from "@ant-design/icons";
import { Alert, App as AntdApp, Form, Modal, Space } from "antd";
import { useTranslation } from "react-i18next";
import { ApiClientError } from "../../api/http.types";
import type { CreateUserInput } from "../../api/users.api";
import { useCreateUser } from "../../hooks/useUsers";
import { getErrorMessage } from "../../lib/errorMessage";
import { UserFormFields } from "./UserFormFields";
import styles from "./CreateUserModal.module.css";

interface CreateUserModalProps {
  open: boolean;
  onClose: () => void;
}

// The create half of class.md's UserFormPage boundary — a Modal on
// UsersListPage rather than a routed page (see changelog.md: a lone
// create form felt disproportionately empty as a full page). Edit's half
// now lives in UserDetailDrawer instead.
export function CreateUserModal({ open, onClose }: CreateUserModalProps) {
  const { t } = useTranslation();
  const { message } = AntdApp.useApp();
  const [form] = Form.useForm<CreateUserInput>();
  const createMutation = useCreateUser();

  // Cancel-only: clears any stale error state left over from a previous
  // failed attempt before the modal reopens next time. Not called on the
  // success path below — a mutation that just succeeded has nothing to
  // reset, and calling reset() from inside that same mutation's own
  // onSuccess caused a render loop (caught by this component's own test
  // hanging, not by tsc/lint).
  function handleCancel() {
    form.resetFields();
    createMutation.reset();
    onClose();
  }

  function handleFinish(values: CreateUserInput) {
    createMutation.mutate(values, {
      onSuccess: () => {
        void message.success(t("users.create.success"));
        form.resetFields();
        onClose();
      },
      onError: (error) => {
        if (error instanceof ApiClientError && error.code === "EMAIL_IN_USE") {
          form.setFields([{ name: "email", errors: [getErrorMessage(error.code, t)] }]);
        }
      },
    });
  }

  const error = createMutation.error;
  const showAlert = createMutation.isError && !(error instanceof ApiClientError && error.code === "EMAIL_IN_USE");

  return (
    <Modal
      open={open}
      onCancel={handleCancel}
      title={
        <Space>
          <UserAddOutlined />
          {t("users.create.title")}
        </Space>
      }
      onOk={() => form.submit()}
      okText={t("users.create.submit")}
      cancelText={t("users.create.cancel")}
      confirmLoading={createMutation.isPending}
      destroyOnHidden
    >
      <Form form={form} layout="vertical" onFinish={handleFinish} disabled={createMutation.isPending}>
        {showAlert && (
          <Alert
            type="error"
            showIcon
            className={styles.alert}
            message={error instanceof ApiClientError ? getErrorMessage(error.code, t) : t("errors.INTERNAL_ERROR")}
          />
        )}
        <UserFormFields form={form} mode="create" />
      </Form>
    </Modal>
  );
}
