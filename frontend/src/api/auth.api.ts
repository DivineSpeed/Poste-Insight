import { z } from "zod";
import { AUTH_ROUTES } from "./auth.api.constants";
import { apiRequest } from "./http";
import { ApiClientError } from "./http.types";
import type { UserRole } from "./enums.generated";
import { loginSchema } from "./schemas/auth.schema.generated";
import { requestPasswordResetSchema } from "./schemas/passwordReset.schema.generated";

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  officeId: string | null;
}

export type LoginCredentials = z.infer<typeof loginSchema>;

export async function login(credentials: LoginCredentials): Promise<SessionUser> {
  const { user } = await apiRequest<{ user: SessionUser }>(AUTH_ROUTES.LOGIN, {
    method: "POST",
    body: credentials,
  });
  return user;
}

export async function logout(): Promise<void> {
  await apiRequest<null>(AUTH_ROUTES.LOGOUT, { method: "POST" });
}

// A 401 here just means "not logged in" — an expected state on first
// load/refresh, resolved as null rather than thrown, so useSession() can
// tell it apart from a real failure (network error, 500). Any other error
// still throws.
export async function getCurrentUser(): Promise<SessionUser | null> {
  try {
    const { user } = await apiRequest<{ user: SessionUser }>(AUTH_ROUTES.ME);
    return user;
  } catch (error) {
    if (error instanceof ApiClientError && error.status === 401) {
      return null;
    }
    throw error;
  }
}

export type RequestPasswordResetInput = z.infer<typeof requestPasswordResetSchema>;

export async function requestPasswordReset(input: RequestPasswordResetInput): Promise<void> {
  await apiRequest<null>(AUTH_ROUTES.REQUEST_PASSWORD_RESET, { method: "POST", body: input });
}
