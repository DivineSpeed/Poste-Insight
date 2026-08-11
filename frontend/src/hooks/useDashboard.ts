import { useQuery } from "@tanstack/react-query";
import * as dashboardApi from "../api/dashboard.api";
import type { GetNetworkDashboardParams, GetOfficeDashboardParams } from "../api/dashboard.api";

const officeDashboardKey = (params: GetOfficeDashboardParams) => ["dashboard", "office", params];

export function useOfficeDashboard(params: GetOfficeDashboardParams) {
  return useQuery({
    queryKey: officeDashboardKey(params),
    queryFn: () => dashboardApi.getOfficeDashboard(params),
  });
}

const networkDashboardKey = (params: GetNetworkDashboardParams) => ["dashboard", "network", params];

export function useNetworkDashboard(params: GetNetworkDashboardParams) {
  return useQuery({
    queryKey: networkDashboardKey(params),
    queryFn: () => dashboardApi.getNetworkDashboard(params),
  });
}
