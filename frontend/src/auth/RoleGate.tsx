import { Spin } from "antd";
import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import type { UserRole } from "../api/enums.generated";
import { ROUTES } from "../routes/paths";
import { useAuth } from "./AuthContext";

// Always nested inside ProtectedRoute (assumes an authenticated user already
// exists) — redirects to the home page when the session's role isn't in
// `allow`, the same redirect-away shape PublicOnlyRoute already uses for a
// mismatched state. Deliberately not built until module B's first
// Admin-only route needed it — see conventions.md's Protected/role-gated
// routing section.
export function RoleGate({ allow, children }: { allow: UserRole[]; children: ReactNode }) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return <Spin fullscreen />;
  }

  if (!user || !allow.includes(user.role)) {
    return <Navigate to={ROUTES.HOME} replace />;
  }

  return <>{children}</>;
}
