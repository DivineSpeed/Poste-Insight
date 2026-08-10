import { z } from "zod";

// A plain YYYY-MM-DD query param (dashboard's from/to, anomalies' new
// from/to filter) — extracted once anomaly.controller.schemas.ts became a
// second caller of dashboard.controller.schemas.ts's own local regex.
export const dateOnlySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD");
