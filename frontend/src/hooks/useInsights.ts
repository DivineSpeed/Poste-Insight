import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as insightsApi from "../api/insights.api";
import type { GetOfficeInsightsParams, RegenerateInsightParams } from "../api/insights.api";

const officeInsightsKey = (params: GetOfficeInsightsParams) => ["insights", "office", params];

export function useOfficeInsights(params: GetOfficeInsightsParams) {
  return useQuery({
    queryKey: officeInsightsKey(params),
    queryFn: () => insightsApi.getOfficeInsights(params),
  });
}

// Invalidates (refetches) the whole per-office bundle rather than hand-
// merging the single regenerated metric into cache — regenerate is a rare,
// user-initiated action, not a hot path, so a plain refetch is simpler and
// safer than manual cache surgery for a saving that doesn't matter here.
export function useRegenerateInsight() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (params: RegenerateInsightParams) => insightsApi.regenerateInsight(params),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: officeInsightsKey({ officeId: variables.officeId }) });
    },
  });
}
