import { ArrowLeftOutlined } from "@ant-design/icons";
import { Button } from "antd";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { USER_ROLE } from "../api/enums.generated";
import { useAuth } from "../auth/AuthContext";
import { NetworkDashboardView } from "./dashboard/NetworkDashboardView";
import { OfficeDashboardView } from "./dashboard/OfficeDashboardView";
import styles from "./DashboardPage.module.css";

// Module C (modules.md): an Office Manager gets the real, locked-to-their-
// own-office view (OfficeDashboardView, module C's shared component). An
// Admin's default landing is the Network view; clicking a ranking-table row
// drills into that office's own Office view instead (modules.md: "this is
// how an Admin reaches a single office's detail, not a filter dropdown on
// the network view itself") — local component state, not a route, matching
// this app's established Drawer/local-state drill-in pattern
// (conventions.md's Detail/create UI shape section). Rendered inside
// ProtectedRoute, so `user` is never actually null here in practice.
export default function DashboardPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [selectedOfficeId, setSelectedOfficeId] = useState<string | null>(null);

  if (user?.role === USER_ROLE.OFFICE_MANAGER && user.officeId) {
    return <OfficeDashboardView officeId={user.officeId} />;
  }

  if (selectedOfficeId) {
    return (
      <div>
        <Button icon={<ArrowLeftOutlined />} className={styles.backButton} onClick={() => setSelectedOfficeId(null)}>
          {t("dashboard.network.backToNetwork")}
        </Button>
        <OfficeDashboardView officeId={selectedOfficeId} />
      </div>
    );
  }

  return <NetworkDashboardView onSelectOffice={setSelectedOfficeId} />;
}
