import { Route, Routes } from "react-router-dom";
import { USER_ROLE } from "../api/enums.generated";
import { ProtectedRoute } from "../auth/ProtectedRoute";
import { PublicOnlyRoute } from "../auth/PublicOnlyRoute";
import { RoleGate } from "../auth/RoleGate";
import HomePage from "../pages/HomePage";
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
      <Route
        path={ROUTES.HOME}
        element={
          <ProtectedRoute>
            <HomePage />
          </ProtectedRoute>
        }
      />
      <Route
        path={ROUTES.USERS}
        element={
          <ProtectedRoute>
            <RoleGate allow={[USER_ROLE.ADMIN]}>
              <UsersListPage />
            </RoleGate>
          </ProtectedRoute>
        }
      />
    </Routes>
  );
}
