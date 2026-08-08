import { AlertOutlined, DashboardOutlined, LineChartOutlined, TeamOutlined } from "@ant-design/icons";
import type { ReactNode } from "react";
import type { UserRole } from "../api/enums.generated";
import { USER_ROLE } from "../api/enums.generated";
import { ROUTES } from "./paths";

export interface NavItem {
  key: string;
  labelKey: string;
  icon: ReactNode;
  path: string;
  allow: UserRole[];
}

// Single source for both AppSidebar's menu items and AppTopbar's
// page-title lookup (matched by path) — one {path, label, icon} triple per
// page instead of two separately hand-synced structures. Dashboard/
// Forecasts are still placeholders until modules C/D ship (see
// pages/DashboardPage.tsx, ForecastsPage.tsx); Anomalies (module E) now
// ships real content (pages/anomalies/AnomaliesListPage.tsx). The nav
// entries themselves were never speculative — modules.md already locks
// this exact page list and the Admin-only Users visibility.
const BOTH_ROLES: UserRole[] = [USER_ROLE.ADMIN, USER_ROLE.OFFICE_MANAGER];

export const NAV_ITEMS: NavItem[] = [
  { key: "dashboard", labelKey: "nav.dashboard", icon: <DashboardOutlined />, path: ROUTES.HOME, allow: BOTH_ROLES },
  { key: "forecasts", labelKey: "nav.forecasts", icon: <LineChartOutlined />, path: ROUTES.FORECASTS, allow: BOTH_ROLES },
  { key: "anomalies", labelKey: "nav.anomalies", icon: <AlertOutlined />, path: ROUTES.ANOMALIES, allow: BOTH_ROLES },
  {
    key: "users",
    labelKey: "users.list.title",
    icon: <TeamOutlined />,
    path: ROUTES.USERS,
    allow: [USER_ROLE.ADMIN],
  },
];
