import type { z } from "zod";
import type { AuthEventType, UserRole } from "./enums.generated";
import { apiRequest } from "./http";
import {
  createUserSchema,
  editUserSchema,
  listUsersQuerySchema,
  setActiveSchema,
} from "./schemas/user.schema.generated";
import { USERS_ROUTES } from "./users.api.constants";

// Mirrors the backend's USER_PUBLIC_SELECT (user.service.ts) — never
// includes passwordHash/sessionVersion, same reasoning as SessionUser.
export interface PublicUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  officeId: string | null;
  isActive: boolean;
  passwordResetRequested: boolean;
  passwordResetRequestedAt: string | null;
}

export interface ActivityLogEntry {
  id: string;
  eventType: AuthEventType;
  occurredAt: string;
}

export interface UserDetail {
  user: PublicUser;
  activityLog: ActivityLogEntry[];
}

export type ListUsersParams = z.infer<typeof listUsersQuerySchema>;

export interface ListUsersResult {
  users: PublicUser[];
  total: number;
  page: number;
  pageSize: number;
}

export async function listUsers(params: ListUsersParams): Promise<ListUsersResult> {
  return apiRequest<ListUsersResult>(USERS_ROUTES.LIST, { query: params });
}

export type CreateUserInput = z.infer<typeof createUserSchema>;

export async function createUser(input: CreateUserInput): Promise<PublicUser> {
  const { user } = await apiRequest<{ user: PublicUser }>(USERS_ROUTES.CREATE, { method: "POST", body: input });
  return user;
}

export type EditUserInput = z.infer<typeof editUserSchema>;

export async function editUser(id: string, input: EditUserInput): Promise<PublicUser> {
  const { user } = await apiRequest<{ user: PublicUser }>(USERS_ROUTES.EDIT(id), { method: "PATCH", body: input });
  return user;
}

export async function getUserDetail(id: string): Promise<UserDetail> {
  return apiRequest<UserDetail>(USERS_ROUTES.DETAIL(id));
}

export type SetActiveInput = z.infer<typeof setActiveSchema>;

export async function setUserActive(id: string, input: SetActiveInput): Promise<PublicUser> {
  const { user } = await apiRequest<{ user: PublicUser }>(USERS_ROUTES.SET_ACTIVE(id), {
    method: "PATCH",
    body: input,
  });
  return user;
}

export async function forceLogoutUser(id: string): Promise<PublicUser> {
  const { user } = await apiRequest<{ user: PublicUser }>(USERS_ROUTES.FORCE_LOGOUT(id), { method: "POST" });
  return user;
}

export async function resetUserPassword(id: string): Promise<PublicUser> {
  const { user } = await apiRequest<{ user: PublicUser }>(USERS_ROUTES.RESET_PASSWORD(id), { method: "POST" });
  return user;
}

export async function deleteUser(id: string): Promise<void> {
  await apiRequest<null>(USERS_ROUTES.DELETE(id), { method: "DELETE" });
}
