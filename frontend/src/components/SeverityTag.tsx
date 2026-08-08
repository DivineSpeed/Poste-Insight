import { CheckCircleOutlined, ExclamationCircleOutlined, WarningOutlined } from "@ant-design/icons";
import { Tag } from "antd";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { AnomalySeverity } from "../api/enums.generated";

interface SeverityTagProps {
  severity: AnomalySeverity;
}

// Severity is state-like (unlike RoleTag's identity pill), same reasoning
// as UserDetailDrawer's activity-log tags — AntD's own preset Tag colors
// are the right fit, no custom CSS needed. Two real callers from the start
// (AnomaliesListPage's list column, AnomalyDetailDrawer's header), not a
// speculative extraction.
const SEVERITY_STYLE: Record<AnomalySeverity, { color: string; icon: ReactNode }> = {
  LOW: { color: "success", icon: <CheckCircleOutlined /> },
  MEDIUM: { color: "warning", icon: <WarningOutlined /> },
  HIGH: { color: "error", icon: <ExclamationCircleOutlined /> },
};

export function SeverityTag({ severity }: SeverityTagProps) {
  const { t } = useTranslation();
  const { color, icon } = SEVERITY_STYLE[severity];

  return (
    <Tag color={color} icon={icon}>
      {t(`anomalies.severity.${severity}`)}
    </Tag>
  );
}
