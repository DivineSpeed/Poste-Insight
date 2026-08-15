export const NOTIFICATIONS_ROUTES = {
  LIST: "/notifications",
  MARK_AS_READ: (id: string) => `/notifications/${id}/read`,
  READ_ALL: "/notifications/read-all",
  STREAM: "/notifications/stream",
} as const;
