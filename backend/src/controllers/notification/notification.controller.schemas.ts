import { z } from "zod";

// No officeId/role-style filter, unlike Anomalies/Users — a notification's
// scope is always "belongs to the requesting user," never something an
// Admin can widen with a query param.
export const listNotificationsQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().optional(),
});
