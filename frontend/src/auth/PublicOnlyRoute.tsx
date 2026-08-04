import { Spin } from "antd";
import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { ROUTES } from "../routes/paths";
import { useAuth } from "./AuthContext";

// Opposite of ProtectedRoute: redirects an already-authenticated user away
// from a public-only route (e.g. /login in a stale tab) instead of toward
// one.
export function PublicOnlyRoute({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return <Spin fullscreen />;
  }

  if (user) {
    return <Navigate to={ROUTES.HOME} replace />;
  }

  return <>{children}</>;
}
