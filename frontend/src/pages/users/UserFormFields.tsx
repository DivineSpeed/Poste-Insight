import { MailOutlined, ShopOutlined, TeamOutlined, UserOutlined } from "@ant-design/icons";
import { Form, Input, Select } from "antd";
import type { FormInstance } from "antd";
import { useTranslation } from "react-i18next";
import type { UserRole } from "../../api/enums.generated";
import { USER_ROLE } from "../../api/enums.generated";
import { useOfficesGroupedByRegion } from "../../hooks/useOffices";
import { createUserSchema, editUserSchema } from "../../api/schemas/user.schema.generated";
import { zodFieldRule } from "../../lib/zodAntdRule";
import { PasswordField } from "./PasswordField";

interface UserFormFieldsProps {
  form: FormInstance;
  mode: "create" | "edit";
  /** edit mode only: the account's current (locked, non-editable) email, shown for a complete field set — see changelog.md. */
  email?: string;
  /** edit mode only: the account's role *before* this edit — an Office Manager's role field is locked (no promotion path), an Admin's stays fully editable (can still demote). See user.service.ts's editUser. */
  initialRole?: UserRole;
  /** edit mode only: wired to the real reset-password action, replacing the old standalone button. */
  onRegeneratePassword?: () => void;
  regeneratingPassword?: boolean;
}

// Shared fullName/role/officeId field set (+ email/password, shown either
// editable or locked depending on mode), reused by CreateUserModal and
// UserDetailDrawer's inline edit mode so the Zod-validated field logic,
// the region-grouped office picker, and the locked-field treatment all
// exist in exactly one place, not duplicated per form — see
// conventions.md's Ant Design form conventions section. fullName/officeId
// validate against editUserSchema in both modes (createUserSchema's own
// rules for those two fields are identical — only email and role differ
// between the two, and role is create-mode-absent now, see below). Email/
// password are never part of an edit submission (not registered as form
// fields there — see PasswordField and the plain disabled Input below),
// matching the backend: neither is ever admin-settable after creation.
//
// No role field in create mode at all — account creation only ever
// produces an Office Manager (supervisor-directed restriction, see
// modules.md module B), so there's no real choice to present. officeId is
// unconditionally required there instead of gated on a role selection.
export function UserFormFields({ form, mode, email, initialRole, onRegeneratePassword, regeneratingPassword }: UserFormFieldsProps) {
  const { t } = useTranslation();
  const { data: officeGroups, isLoading: officesLoading } = useOfficesGroupedByRegion();
  const role = Form.useWatch<UserRole | undefined>("role", form);
  const showOfficeField = mode === "create" || role === USER_ROLE.OFFICE_MANAGER;
  // An Office Manager can never become an Admin (Create or Edit) — the
  // Select is disabled rather than hidden so the field stays visible and
  // consistent between the two edit cases; disabled AntD fields still
  // submit their current value, so this never blocks the (unchanged) role
  // requirement itself. Same "avoid an avoidable failed request" reasoning
  // ConfirmAction's self-row guarding already applies elsewhere.
  const roleFieldLocked = mode === "edit" && initialRole === USER_ROLE.OFFICE_MANAGER;

  const officeSelectOptions = officeGroups.map((group) => ({
    label: group.label,
    options: group.offices.map((office) => ({ label: office.name, value: office.id })),
  }));

  return (
    <>
      {mode === "create" ? (
        <Form.Item
          name="email"
          label={t("users.form.email")}
          validateFirst
          rules={[{ required: true, message: t("validation.required") }, zodFieldRule(createUserSchema, "email", t)]}
        >
          <Input prefix={<MailOutlined />} autoComplete="off" />
        </Form.Item>
      ) : (
        <Form.Item label={t("users.form.email")}>
          <Input prefix={<MailOutlined />} value={email} disabled />
        </Form.Item>
      )}
      <PasswordField editable={mode === "edit"} onRegenerate={onRegeneratePassword} loading={regeneratingPassword} />
      <Form.Item
        name="fullName"
        label={t("users.form.fullName")}
        validateFirst
        rules={[{ required: true, message: t("validation.required") }, zodFieldRule(editUserSchema, "fullName", t)]}
      >
        <Input prefix={<UserOutlined />} autoComplete="off" />
      </Form.Item>
      {mode === "edit" && (
        <Form.Item name="role" label={t("users.form.role")} rules={[{ required: true, message: t("validation.required") }]}>
          <Select
            prefix={<TeamOutlined />}
            disabled={roleFieldLocked}
            options={Object.values(USER_ROLE).map((value) => ({ label: t(`users.role.${value}`), value }))}
          />
        </Form.Item>
      )}
      {showOfficeField && (
        <Form.Item
          name="officeId"
          label={t("users.form.office")}
          validateFirst
          // preserve={false}: without it, AntD keeps a field's value in the
          // form's internal store even after its Form.Item unmounts —
          // switching role back to ADMIN would otherwise silently leave a
          // stale officeId in the submitted payload, which the backend
          // rejects (OFFICE_NOT_ALLOWED_FOR_ADMIN). This drops the value
          // the moment the field disappears, matching the actual intent.
          preserve={false}
          rules={[{ required: true, message: t("validation.required") }, zodFieldRule(editUserSchema, "officeId", t)]}
        >
          <Select
            prefix={<ShopOutlined />}
            showSearch
            optionFilterProp="label"
            loading={officesLoading}
            options={officeSelectOptions}
          />
        </Form.Item>
      )}
    </>
  );
}
