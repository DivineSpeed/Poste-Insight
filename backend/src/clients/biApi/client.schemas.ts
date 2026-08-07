import { z } from "zod";

// The id here IS the Office primary key (see conventions.md's Naming
// section: Office.id and Anomaly.id are the BI/ML side's own external ids,
// not locally generated).
export const officeSchema = z.object({
  id: z.string(),
  name: z.string(),
  region: z.string().nullable(),
});

export const officesResponseSchema = z.array(officeSchema);

export type Office = z.infer<typeof officeSchema>;

// API-CONTRACT.md's /kpis row, on the wire, validated as-is — the literal
// snake_case/bureau_id shape the BI/ML API actually sends. `.transform()`
// immediately maps it to this codebase's own camelCase/office vocabulary
// (conventions.md's Naming section) so nothing downstream of this file ever
// sees `bureau_id`/`period_start`/etc. — the same "literal wire vocabulary
// stays at the boundary, English/camelCase everywhere else" rule
// `getOffices()` already follows; `/bureaus`' own fields (id/name/region)
// just never needed a transform to prove it.
export const kpiRowSchema = z
  .object({
    period_start: z.string(),
    bureau_id: z.string(),
    clients_count: z.number(),
    ops_count: z.number(),
    revenue: z.number(),
    avg_wait_time_min: z.number().nullable(),
    avg_processing_time_min: z.number().nullable(),
    parcel_volume: z.number(),
    avg_parcel_delay_days: z.number().nullable(),
    delayed_parcel_count: z.number(),
    active_agents_count: z.number(),
    complaints_count: z.number().nullable(),
  })
  .transform((row) => ({
    periodStart: row.period_start,
    officeId: row.bureau_id,
    clientsCount: row.clients_count,
    opsCount: row.ops_count,
    revenue: row.revenue,
    avgWaitTimeMin: row.avg_wait_time_min,
    avgProcessingTimeMin: row.avg_processing_time_min,
    parcelVolume: row.parcel_volume,
    avgParcelDelayDays: row.avg_parcel_delay_days,
    delayedParcelCount: row.delayed_parcel_count,
    activeAgentsCount: row.active_agents_count,
    complaintsCount: row.complaints_count,
  }));

export const kpisResponseSchema = z.array(kpiRowSchema);

export type KpiRow = z.infer<typeof kpiRowSchema>;

// API-CONTRACT.md's /anomalies row — same wire-shape-in, camelCase/office-
// vocabulary-out transform as kpiRowSchema above. `details` is deliberately
// free-form (can be {}) — rendered/handled generically, never assumed to
// have a fixed shape.
export const anomalyRowSchema = z
  .object({
    id: z.string(),
    occurred_at: z.string(),
    bureau_id: z.string(),
    anomaly_score: z.number(),
    details: z.record(z.unknown()),
  })
  .transform((row) => ({
    id: row.id,
    occurredAt: row.occurred_at,
    officeId: row.bureau_id,
    anomalyScore: row.anomaly_score,
    details: row.details,
  }));

export const anomaliesResponseSchema = z.array(anomalyRowSchema);

export type AnomalyRow = z.infer<typeof anomalyRowSchema>;
