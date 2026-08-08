import { z } from "zod";

// officeId is accepted here for an Administrator's own optional filter —
// an Office Manager's request always gets its officeId overridden to their
// own (anomaly.controller.ts), never trusting this query param for a
// scoped role. No search/sort/date-range params: refinement.md's main
// scenario for `Consult anomaly alerts` only documents the office filter
// and a fixed most-recent-first order.
export const listAnomaliesQuerySchema = z.object({
  officeId: z.string().min(1).optional(),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().optional(),
});
