import { RedoOutlined } from "@ant-design/icons";
import { Button, Form, Input, Space } from "antd";
import { useTranslation } from "react-i18next";
import { ConfirmAction } from "../../components/ConfirmAction";
import styles from "./PasswordField.module.css";

// Never a real value — an Admin never sets or sees a password (modules.md:
// always auto-generated server-side, emailed, never shown in the UI). Fed
// into an Input.Password, so the browser's own masking renders it as dots
// regardless of content — the actual string is never meaningful.
const MASKED_PASSWORD_VALUE = "not-a-real-password";

interface PasswordFieldProps {
  /** Whether the regenerate icon renders at all. false only in CreateUserModal (nothing to regenerate yet — the real password is generated server-side at submission) — no icon there rather than a disabled, inert one. true in UserDetailDrawer's edit mode, where it's a real action, replacing the old standalone "Réinitialiser le mot de passe" button. */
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
        {editable && (
          <ConfirmAction
            tooltip={t("users.actions.resetPassword")}
            confirmTitle={t("users.actions.resetPasswordConfirm")}
            onConfirm={onRegenerate}
          >
            <Button
              icon={<RedoOutlined />}
              loading={loading}
              className={styles.regenerateButton}
              aria-label={t("users.actions.resetPassword")}
            />
          </ConfirmAction>
        )}
      </Space.Compact>
    </Form.Item>
  );
}
