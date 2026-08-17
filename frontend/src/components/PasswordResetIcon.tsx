import { RedoOutlined } from "@ant-design/icons";
import { Tooltip } from "antd";
import { useTranslation } from "react-i18next";
import styles from "./PasswordResetIcon.module.css";

interface PasswordResetIconProps {
  size?: number;
}

// Plain gold RedoOutlined + Tooltip. Kept as its own component rather than inlined into either
// caller — the "one shared piece, two real callers" win from extracting it still holds.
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
