import type { ReactNode } from "react";
import { useSession } from "../hooks/useSession";
import { AuthContext } from "./AuthContext";

// Wraps one useSession() query (GET /auth/me) near the app root — the
// single source of truth for "who's logged in," never duplicated into
// local component state or localStorage. See conventions.md's
// Protected/role-gated routing section.
export function AuthProvider({ children }: { children: ReactNode }) {
  const { data, isLoading } = useSession();

  return <AuthContext.Provider value={{ user: data ?? null, isLoading }}>{children}</AuthContext.Provider>;
}
