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
import PasswordRevealPage from "../pages/PasswordRevealPage";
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
      {/* Public and auth-agnostic — deliberately not PublicOnlyRoute (would
      bounce an already-logged-in Admin away before they could see/copy a
      just-created user's password) or ProtectedRoute (the recipient has no
      session at all). */}
      <Route path={ROUTES.REVEAL_PASSWORD} element={<PasswordRevealPage />} />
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
