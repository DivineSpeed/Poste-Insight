import { RedoOutlined } from "@ant-design/icons";
import { Form, Input, Space } from "antd";
import { useTranslation } from "react-i18next";
import { ConfirmAction } from "../../components/ConfirmAction";

// Never a real value — an Admin never sets or sees a password (modules.md:
// always auto-generated server-side, emailed, never shown in the UI). Fed
// into an Input.Password, so the browser's own masking renders it as dots
// regardless of content — the actual string is never meaningful.
const MASKED_PASSWORD_VALUE = "not-a-real-password";

interface PasswordFieldProps {
  /** Whether the regenerate icon performs a real action here. false in CreateUserModal (nothing to regenerate yet — the real password is generated server-side at submission) and in UserDetailDrawer's view mode; true only in the drawer's edit mode, where it replaces the old standalone "Réinitialiser le mot de passe" button. */
  editable: boolean;
  onRegenerate?: () => void;
  loading?: boolean;
}

export function PasswordField({ editable, onRegenerate, loading }: PasswordFieldProps) {
  const { t } = useTranslation();

  return (
    // htmlFor/id set explicitly — this Form.Item has no `name` (it's not a
    // real submittable field), so AntD never auto-generates the label's
    // `for` attribute the way it does for named fields. Without this, the
    // label renders but is genuinely unassociated with the input for
    // assistive tech, not just for getByLabelText in tests.
    <Form.Item label={t("users.form.password")} htmlFor="password-field-display">
      <Space.Compact style={{ width: "100%" }}>
        <Input.Password id="password-field-display" value={MASKED_PASSWORD_VALUE} disabled visibilityToggle={false} />
        <ConfirmAction
          tooltip={t("users.actions.resetPassword")}
          icon={<RedoOutlined />}
          disabled={!editable}
          loading={editable ? loading : undefined}
          confirmTitle={editable ? t("users.actions.resetPasswordConfirm") : undefined}
          onConfirm={editable ? onRegenerate : undefined}
        />
      </Space.Compact>
    </Form.Item>
  );
}
