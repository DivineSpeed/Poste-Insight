import type { PredictionMetric } from "./enums.generated";
import { INSIGHTS_ROUTES } from "./insights.api.constants";
import { apiRequest } from "./http";

// Mirrors insightGeneration.service.ts's own zod-validated JSON contract —
// three fields, not one paragraph, so the frontend can render a headline
// plus two icon-led rows instead of a prose block (InsightBubble.tsx).
export interface InsightContent {
  headline: string;
  explanation: string;
  recommendation: string;
}

// Mirrors insight.controller.ts's response shape exactly — null for a
// metric with no AIInsight row generated yet (either not reached by the
// eager scan, or genuinely no forecast data for that office/metric).
export interface OfficeInsight {
  content: InsightContent;
  lastGeneratedAt: string;
}

export interface OfficeInsights {
  clientsCount: OfficeInsight | null;
  revenue: OfficeInsight | null;
  opsCount: OfficeInsight | null;
}

export interface GetOfficeInsightsResponse {
  insights: OfficeInsights;
}

// A `type`, not `interface` — same reasoning as forecasts.api.ts's
// GetOfficeForecastParams (apiRequest's `query` option needs the implicit
// index-signature compatibility only a `type` alias gets).
export type GetOfficeInsightsParams = {
  officeId?: string;
};

export async function getOfficeInsights(params: GetOfficeInsightsParams): Promise<GetOfficeInsightsResponse> {
  return apiRequest<GetOfficeInsightsResponse>(INSIGHTS_ROUTES.OFFICE, { query: params });
}

export interface RegenerateInsightParams {
  officeId: string;
  metric: PredictionMetric;
}

export interface RegenerateInsightResponse {
  insight: OfficeInsight | null;
}

export async function regenerateInsight(params: RegenerateInsightParams): Promise<RegenerateInsightResponse> {
  return apiRequest<RegenerateInsightResponse>(INSIGHTS_ROUTES.REGENERATE, { method: "POST", body: params });
}
