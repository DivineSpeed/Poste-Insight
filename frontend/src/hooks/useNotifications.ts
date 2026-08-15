import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import * as notificationsApi from "../api/notifications.api";
import type { ListNotificationsResult, NotificationItem } from "../api/notifications.api";
import { NOTIFICATIONS_ROUTES } from "../api/notifications.api.constants";
import { useSse } from "./useSse";

export const NOTIFICATIONS_LIST_KEY = ["notifications", "list"];
const notificationsListKey = (pageSize: number) => [...NOTIFICATIONS_LIST_KEY, pageSize];

// A "Load more" button (not a dedicated full inbox page — module F: no
// separate Notifications route exists) appends pages into one growing,
// still-scrollable list rather than replacing them — useInfiniteQuery is
// the natural fit (first use in this codebase; every other list here is
// server-paginated Table/local-page-state, not append-on-demand).
// getNextPageParam reads total/page/pageSize from the response itself
// (already returned by GET /notifications) rather than tracking a separate
// "have we reached the end" flag.
export function useNotificationsList(pageSize: number) {
  return useInfiniteQuery({
    queryKey: notificationsListKey(pageSize),
    queryFn: ({ pageParam }) => notificationsApi.listNotifications({ page: pageParam, pageSize }),
    initialPageParam: 1,
    getNextPageParam: (lastPage: ListNotificationsResult) =>
      lastPage.page * lastPage.pageSize < lastPage.total ? lastPage.page + 1 : undefined,
  });
}

export function useMarkNotificationAsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => notificationsApi.markNotificationAsRead(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_LIST_KEY }),
  });
}

export function useMarkAllNotificationsAsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => notificationsApi.markAllNotificationsAsRead(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_LIST_KEY }),
  });
}

// Live arrivals refetch rather than hand-merge into the cached pages — the
// same "rare event, not worth manual cache surgery" reasoning
// useInsights.ts's useRegenerateInsight already applies. Invalidating an
// infinite query refetches every page already loaded (not just the first),
// so a "Load more"-expanded list stays fully consistent, not just its first
// page — still reads as instant to the user for a handful of loaded pages.
// Deliberately unlike AnomaliesListPage's own un-merged "N new" banner (a
// busy, filtered table where an unannounced live insert would be
// disorienting) — a small bell badge doesn't have that problem, so it
// updates without requiring a click.
export function useNotificationsLiveUpdates(): void {
  const queryClient = useQueryClient();
  useSse<NotificationItem>(NOTIFICATIONS_ROUTES.STREAM, "notification.created", () => {
    void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_LIST_KEY });
  });
}
