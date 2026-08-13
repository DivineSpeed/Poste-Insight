import { ArrowLeftOutlined } from "@ant-design/icons";
import { Button } from "antd";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { USER_ROLE } from "../api/enums.generated";
import { useAuth } from "../auth/AuthContext";
import { SPACING } from "../theme/tokens";
import { NetworkForecastView } from "./forecasts/NetworkForecastView";
import { OfficeForecastView } from "./forecasts/OfficeForecastView";

// Module D (Forecasts Display, modules.md) — same drill-in shape as
// DashboardPage.tsx (module C): an Office Manager gets the real, locked-to-
// their-own-office view; an Admin's default landing is the Network view,
// selecting an office from its picker (NetworkForecastView's own — module D
// has no ranking table to click, unlike module C) drills into that office's
// Office view instead. Local component state, not a route, same reasoning
// DashboardPage.tsx already documents. Rendered inside ProtectedRoute, so
// `user` is never actually null here in practice.
export default function ForecastsPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [selectedOfficeId, setSelectedOfficeId] = useState<string | null>(null);

  if (user?.role === USER_ROLE.OFFICE_MANAGER && user.officeId) {
    return <OfficeForecastView officeId={user.officeId} />;
  }

  if (selectedOfficeId) {
    return (
      <div>
        <Button icon={<ArrowLeftOutlined />} style={{ marginBottom: SPACING.md }} onClick={() => setSelectedOfficeId(null)}>
          {t("dashboard.network.backToNetwork")}
        </Button>
        <OfficeForecastView officeId={selectedOfficeId} />
      </div>
    );
  }

  return <NetworkForecastView onSelectOffice={setSelectedOfficeId} />;
}
