import { CrownOutlined, ShopOutlined } from "@ant-design/icons";
import { Tag } from "antd";
import { useTranslation } from "react-i18next";
import type { UserRole } from "../api/enums.generated";
import { USER_ROLE } from "../api/enums.generated";
import styles from "./RoleTag.module.css";

interface RoleTagProps {
  role: UserRole;
}

// Role isn't a status (AntD's red/green/amber vocabulary doesn't apply), so it's styled as an
// identity pill instead: Admin gets a navy-tinted pill (reusing NEUTRAL_COLORS/BRAND_COLORS via
// CSS vars, not a new color), Office Manager a deliberately quieter neutral one — the contrast
// itself signals the role hierarchy.
export function RoleTag({ role }: RoleTagProps) {
  const { t } = useTranslation();
  const isAdmin = role === USER_ROLE.ADMIN;

  return (
    <Tag icon={isAdmin ? <CrownOutlined /> : <ShopOutlined />} className={isAdmin ? styles.admin : styles.officeManager}>
      {t(`users.role.${role}`)}
    </Tag>
  );
}
