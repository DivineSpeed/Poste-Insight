import { z } from "zod";

const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD");
const granularitySchema = z.enum(["daily", "monthly", "yearly"]);

// officeId is accepted here for an Administrator's own optional filter — an
// Office Manager's request always gets its officeId overridden to their own
// (dashboard.controller.ts, via lib/officeScope.ts), never trusting this
// query param for a scoped role. Same shape as listAnomaliesQuerySchema's
// own officeId handling.
export const officeDashboardQuerySchema = z
  .object({
    officeId: z.string().min(1).optional(),
    from: dateOnly,
    to: dateOnly,
    granularity: granularitySchema.optional(),
  })
  .refine((query) => query.from <= query.to, { message: "from must not be after to", path: ["from"] });

export const networkDashboardQuerySchema = z
  .object({
    from: dateOnly,
    to: dateOnly,
    granularity: granularitySchema.optional(),
    sortBy: z.enum(["clientsCount", "revenue", "opsCount"]).optional(),
  })
  .refine((query) => query.from <= query.to, { message: "from must not be after to", path: ["from"] });
