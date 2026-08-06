import { Typography } from "antd";
import { useTranslation } from "react-i18next";
import { useAuth } from "../auth/AuthContext";

const { Title } = Typography;

// Dashboard placeholder — module C replaces this with the real
// office/network dashboard (modules.md). Renamed from HomePage.tsx now
// that AppShell gives it a real nav identity alongside Forecasts/Anomalies
// (rather than being a generic "authenticated home"); logout moved to
// AppTopbar, so this page has nothing left to do but greet the user.
// Rendered inside ProtectedRoute, so `user` is never actually null here in
// practice. No CSS Module — AppShell's content wrapper already provides
// the page's outer padding.
export default function DashboardPage() {
  const { t } = useTranslation();
  const { user } = useAuth();

  return <Title level={3}>{t("auth.welcome", { fullName: user?.fullName ?? "" })}</Title>;
}
