import { z } from "zod";

// officeId is accepted here for an Administrator's own optional filter —
// an Office Manager's request always gets its officeId overridden to their
// own (forecast.controller.ts, via lib/officeScope.ts), never trusting this
// query param for a scoped role. Same shape as dashboard.controller.schemas.ts's
// own officeId handling. No from/to/granularity: unlike the dashboard, this
// endpoint always serves the whole stored forecast window, not an arbitrary
// range.
export const officeForecastQuerySchema = z.object({
  officeId: z.string().min(1).optional(),
});
