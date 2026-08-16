import { PredictionMetric } from "@prisma/client";
import { z } from "zod";

// officeId is accepted here for an Administrator's own optional filter — an Office Manager's
// request always gets its officeId overridden to their own, never trusting this query param for
// a scoped role.
export const officeInsightsQuerySchema = z.object({
  officeId: z.string().min(1).optional(),
});

export const regenerateInsightSchema = z.object({
  officeId: z.string().min(1),
  metric: z.nativeEnum(PredictionMetric),
});
