import { DATA_REFRESH_ROUTES } from "./dataRefresh.api.constants";
import { apiRequest } from "./http";

// Mirrors dataRefresh.service.ts's RefreshStatus exactly (US-17).
export interface RefreshStatus {
  lastCompletedAt: string | null;
  isRefreshing: boolean;
}

export async function getRefreshStatus(): Promise<RefreshStatus> {
  return apiRequest<RefreshStatus>(DATA_REFRESH_ROUTES.STATUS);
}

export async function triggerRefresh(): Promise<RefreshStatus> {
  return apiRequest<RefreshStatus>(DATA_REFRESH_ROUTES.TRIGGER, { method: "POST" });
}
