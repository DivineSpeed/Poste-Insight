import { Route, Routes } from "react-router-dom";
import { USER_ROLE } from "../api/enums.generated";
import { ProtectedRoute } from "../auth/ProtectedRoute";
import { PublicOnlyRoute } from "../auth/PublicOnlyRoute";
import { RoleGate } from "../auth/RoleGate";
import { AppShell } from "../layouts/AppShell";
import AnomaliesListPage from "../pages/anomalies/AnomaliesListPage";
import DashboardPage from "../pages/DashboardPage";
import ForecastsPage from "../pages/ForecastsPage";
import LoginPage from "../pages/LoginPage";
import UsersListPage from "../pages/users/UsersListPage";
import { ROUTES } from "./paths";

export function AppRoutes() {
  return (
    <Routes>
      <Route
        path={ROUTES.LOGIN}
        element={
          <PublicOnlyRoute>
            <LoginPage />
          </PublicOnlyRoute>
        }
      />
      {/* AppShell is one nested layout route wrapped once in ProtectedRoute,
      instead of every page below repeating it — see layouts/AppShell.tsx. */}
      <Route
        element={
          <ProtectedRoute>
            <AppShell />
          </ProtectedRoute>
        }
      >
        <Route path={ROUTES.HOME} element={<DashboardPage />} />
        <Route path={ROUTES.FORECASTS} element={<ForecastsPage />} />
        <Route path={ROUTES.ANOMALIES} element={<AnomaliesListPage />} />
        <Route
          path={ROUTES.USERS}
          element={
            <RoleGate allow={[USER_ROLE.ADMIN]}>
              <UsersListPage />
            </RoleGate>
          }
        />
      </Route>
    </Routes>
  );
}
