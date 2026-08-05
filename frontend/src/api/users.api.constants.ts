export const USERS_ROUTES = {
  LIST: "/users",
  CREATE: "/users",
  DETAIL: (id: string) => `/users/${id}`,
  EDIT: (id: string) => `/users/${id}`,
  SET_ACTIVE: (id: string) => `/users/${id}/active`,
  FORCE_LOGOUT: (id: string) => `/users/${id}/force-logout`,
  RESET_PASSWORD: (id: string) => `/users/${id}/reset-password`,
  DELETE: (id: string) => `/users/${id}`,
} as const;
