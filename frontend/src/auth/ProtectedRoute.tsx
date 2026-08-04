import { Spin } from "antd";
import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { ROUTES } from "../routes/paths";
import { useAuth } from "./AuthContext";

// Redirects to /login once loading resolves and no session was found. A
// 401 from any other call also lands here on the next render — http.ts
// clears the cached session, this component just reacts to it, no
// imperative navigation involved. See conventions.md.
export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return <Spin fullscreen />;
  }

  if (!user) {
    return <Navigate to={ROUTES.LOGIN} replace />;
  }

  return <>{children}</>;
}
