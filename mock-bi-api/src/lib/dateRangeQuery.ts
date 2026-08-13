import { z } from "zod";

// API-CONTRACT.md's period-range/date-filter query params. Kept in mock-bi-api's
// own vocabulary (bureau_id, not officeId — see conventions.md's Naming
// section: this package intentionally mimics the coworker's real API).
const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "must be YYYY-MM-DD");

// granularity deliberately omits "hourly" — API-CONTRACT.md marks it
// available "only if their data warehouse can produce it," and this mock's
// data warehouse doesn't. A request for it 400s, giving module H's
// documented day-of-week fallback something real to catch.
export const kpiQuerySchema = z.object({
  bureau_id: z.string().optional(),
  from: dateOnly,
  to: dateOnly,
  granularity: z.enum(["daily", "monthly", "yearly"]).optional().default("daily"),
});

export type KpiQuery = z.infer<typeof kpiQuerySchema>;

export const anomalyQuerySchema = z.object({
  bureau_id: z.string().optional(),
  from: dateOnly.optional(),
  to: dateOnly.optional(),
});

export type AnomalyQuery = z.infer<typeof anomalyQuerySchema>;

export const predictionQuerySchema = z.object({
  bureau_id: z.string().optional(),
  metric: z.enum(["clients_count", "revenue", "ops_count"]).optional(),
  from: dateOnly,
  to: dateOnly,
  granularity: z.enum(["daily", "monthly", "yearly"]).optional().default("daily"),
});

export type PredictionQuery = z.infer<typeof predictionQuerySchema>;
