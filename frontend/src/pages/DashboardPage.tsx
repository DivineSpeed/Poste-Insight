import { Typography } from "antd";
import { useTranslation } from "react-i18next";
import { USER_ROLE } from "../api/enums.generated";
import { useAuth } from "../auth/AuthContext";
import { OfficeDashboardView } from "./dashboard/OfficeDashboardView";

const { Title, Paragraph } = Typography;

// Module C (modules.md): an Office Manager gets the real, locked-to-their-
// own-office view (OfficeDashboardView, module C's shared component).
// Admin's Network view (their default landing) ships in Phase 5 — until
// then, a placeholder greeting, same incremental-rollout pattern this page
// and AnomaliesPage themselves followed before their own modules shipped.
// Rendered inside ProtectedRoute, so `user` is never actually null here in
// practice. No CSS Module — AppShell's content wrapper already provides
// the page's outer padding.
export default function DashboardPage() {
  const { t } = useTranslation();
  const { user } = useAuth();

  if (user?.role === USER_ROLE.OFFICE_MANAGER && user.officeId) {
    return <OfficeDashboardView officeId={user.officeId} />;
  }

  return (
    <>
      <Title level={3}>{t("auth.welcome", { fullName: user?.fullName ?? "" })}</Title>
      <Paragraph type="secondary">{t("nav.comingSoon")}</Paragraph>
    </>
  );
}
