import { z } from "zod";

// Shared YYYY-MM-DD query-param regex (dashboard's and anomalies' from/to filters) — one place
// instead of two independently hand-typed copies.
export const dateOnlySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD");
