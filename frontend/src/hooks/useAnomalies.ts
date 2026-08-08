import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import * as anomaliesApi from "../api/anomalies.api";
import type { AnomalySummary, ListAnomaliesParams } from "../api/anomalies.api";
import { ANOMALIES_ROUTES } from "../api/anomalies.api.constants";
import { useSse } from "./useSse";

export const ANOMALIES_LIST_KEY = ["anomalies", "list"];
const anomaliesListKey = (params: ListAnomaliesParams) => [...ANOMALIES_LIST_KEY, params];
const anomalyDetailKey = (id: string) => ["anomalies", "detail", id];

export function useAnomaliesList(params: ListAnomaliesParams) {
  return useQuery({
    queryKey: anomaliesListKey(params),
    queryFn: () => anomaliesApi.listAnomalies(params),
  });
}

export function useAnomaly(id: string) {
  return useQuery({
    queryKey: anomalyDetailKey(id),
    queryFn: () => anomaliesApi.getAnomaly(id),
  });
}

// Module E: "new anomalies appear... without a refresh" — rather than
// silently mutating whatever page/filter is currently on screen (a live
// insert would be actively confusing past page 1, or under a filter it
// doesn't match), this only tracks a count of not-yet-seen matching
// anomalies; the caller (AnomaliesListPage) decides what "acknowledging"
// them means (reset to page 1 + refetch).
//
// An Office Manager's stream connection is already office-scoped
// server-side (anomaly.controller.ts's stream), but an Admin's isn't — so
// officeId is re-checked here too, or an Admin filtered to one office
// would see "N new" for an anomaly in a different office the filter
// already excludes.
export function useNewAnomaliesBanner(officeId?: string): { newCount: number; clear: () => void } {
  // "Adjusting state when a prop changes," React's own recommended
  // during-render pattern (react.dev/learn/you-might-not-need-an-effect)
  // rather than an effect + setState — react-hooks/set-state-in-effect
  // flags the effect version as an avoidable cascading render.
  const [trackedOfficeId, setTrackedOfficeId] = useState(officeId);
  const [newCount, setNewCount] = useState(0);
  if (officeId !== trackedOfficeId) {
    setTrackedOfficeId(officeId);
    setNewCount(0);
  }

  useSse<AnomalySummary>(ANOMALIES_ROUTES.STREAM, "anomaly.flagged", (anomaly) => {
    if (officeId && anomaly.officeId !== officeId) {
      return;
    }
    setNewCount((count) => count + 1);
  });

  return { newCount, clear: () => setNewCount(0) };
}
