import { PredictionMetric } from "@prisma/client";
import { z } from "zod";

// officeId is accepted here for an Administrator's own optional filter — an
// Office Manager's request always gets its officeId overridden to their own
// (insight.controller.ts, via lib/officeScope.ts), never trusting this
// query param for a scoped role. Same shape as forecast.controller.schemas.ts's
// own officeId handling.
export const officeInsightsQuerySchema = z.object({
  officeId: z.string().min(1).optional(),
});

export const regenerateInsightSchema = z.object({
  officeId: z.string().min(1),
  metric: z.nativeEnum(PredictionMetric),
});
