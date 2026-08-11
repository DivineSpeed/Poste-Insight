import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as dataRefreshApi from "../api/dataRefresh.api";

const REFRESH_STATUS_KEY = ["dataRefresh", "status"];

// Polls periodically so DataRefreshControl's timer/cooldown also reflects a
// cron-triggered refresh, not just this Admin's own click — the status is
// shared across however triggered it (kpiRefreshStatus.ts), not per-session.
const STATUS_POLL_INTERVAL_MS = 30_000;

export function useRefreshStatus() {
  return useQuery({
    queryKey: REFRESH_STATUS_KEY,
    queryFn: dataRefreshApi.getRefreshStatus,
    refetchInterval: STATUS_POLL_INTERVAL_MS,
  });
}

export function useTriggerRefresh() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => dataRefreshApi.triggerRefresh(),
    onSuccess: (status) => {
      queryClient.setQueryData(REFRESH_STATUS_KEY, status);
    },
  });
}
