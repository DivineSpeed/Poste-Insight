import { AnomalySeverity } from "@prisma/client";
import { z } from "zod";
import { dateOnlySchema } from "../../lib/dateOnlySchema";

// officeId is accepted here for an Administrator's own optional filter —
// an Office Manager's request always gets its officeId overridden to their
// own (anomaly.controller.ts), never trusting this query param for a
// scoped role. severity/from/to were added after refinement.md's original
// "office filter only" scope proved too narrow in practice (refinement.md
// updated in the same change) — still no free-text search/sort, unlike
// Users, since occurredAt desc stays the one fixed order.
//
// severity accepts either one value or several (?severity=HIGH or
// ?severity=MEDIUM&severity=HIGH) — Express's own query parser already
// turns a repeated key into an array, a bare value stays a scalar, so the
// preprocess step just normalizes both shapes to an array before validation.
export const listAnomaliesQuerySchema = z.object({
  officeId: z.string().min(1).optional(),
  severity: z.preprocess(
    (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
    z.array(z.nativeEnum(AnomalySeverity)).optional(),
  ),
  from: dateOnlySchema.optional(),
  to: dateOnlySchema.optional(),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().optional(),
});
