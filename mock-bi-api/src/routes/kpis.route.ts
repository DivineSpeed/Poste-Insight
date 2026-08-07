import { Router } from "express";
import kpisData from "../data/kpis.json";
import { aggregateKpiRows, type KpiRow } from "../lib/aggregateKpiRows";
import { kpiQuerySchema } from "../lib/dateRangeQuery";

// Explicit cast, not relying on TS's structural inference over a 73k-row
// JSON literal — that inference is what trips type-aware lint rules into
// resolving the import as an error type (see conventions.md's Tooling
// section on type-checked ESLint rules).
const kpis = kpisData as KpiRow[];

export const kpisRouter = Router();

kpisRouter.get("/", (req, res) => {
  const parsed = kpiQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues.map((issue) => issue.message).join(", ") });
    return;
  }
  const { bureau_id, from, to, granularity } = parsed.data;

  const filtered = kpis.filter(
    (row) => (!bureau_id || row.bureau_id === bureau_id) && row.period_start >= from && row.period_start <= to,
  );

  res.json(aggregateKpiRows(filtered, granularity));
});
