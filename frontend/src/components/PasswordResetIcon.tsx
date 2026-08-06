import { RedoOutlined } from "@ant-design/icons";
import { Tooltip } from "antd";
import { useTranslation } from "react-i18next";
import styles from "./PasswordResetIcon.module.css";

interface PasswordResetIconProps {
  size?: number;
}

// Plain gold RedoOutlined + Tooltip — the same treatment used before the
// triangle-frame variants (both tried and reverted per real feedback).
// Kept as its own component rather than inlined back into both callers:
// the "one shared piece, two real callers" win from extracting it in the
// first place still holds even though the visual design itself reverted.
export function PasswordResetIcon({ size = 16 }: PasswordResetIconProps) {
  const { t } = useTranslation();

  return (
    <Tooltip title={t("users.list.passwordResetBadge")}>
      <RedoOutlined
        className={styles.icon}
        style={{ fontSize: size }}
        aria-label={t("users.list.passwordResetBadge")}
      />
    </Tooltip>
  );
}
