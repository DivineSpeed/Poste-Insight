import { useQuery } from "@tanstack/react-query";
import * as dashboardApi from "../api/dashboard.api";
import type { GetOfficeDashboardParams } from "../api/dashboard.api";

const officeDashboardKey = (params: GetOfficeDashboardParams) => ["dashboard", "office", params];

export function useOfficeDashboard(params: GetOfficeDashboardParams) {
  return useQuery({
    queryKey: officeDashboardKey(params),
    queryFn: () => dashboardApi.getOfficeDashboard(params),
  });
}
