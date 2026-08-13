import { useQuery } from "@tanstack/react-query";
import * as forecastsApi from "../api/forecasts.api";
import type { GetOfficeForecastParams } from "../api/forecasts.api";

const officeForecastKey = (params: GetOfficeForecastParams) => ["forecasts", "office", params];

export function useOfficeForecast(params: GetOfficeForecastParams) {
  return useQuery({
    queryKey: officeForecastKey(params),
    queryFn: () => forecastsApi.getOfficeForecast(params),
  });
}

const networkForecastKey = ["forecasts", "network"];

export function useNetworkForecast() {
  return useQuery({
    queryKey: networkForecastKey,
    queryFn: () => forecastsApi.getNetworkForecast(),
  });
}
