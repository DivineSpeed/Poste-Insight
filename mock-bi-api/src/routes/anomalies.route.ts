import { Router } from "express";
import anomaliesData from "../data/anomalies.json";
import { anomalyQuerySchema } from "../lib/dateRangeQuery";

interface AnomalyRow {
  id: string;
  occurred_at: string;
  bureau_id: string;
  anomaly_score: number;
  details: Record<string, unknown>;
}

// Explicit cast — same reasoning as kpis.route.ts's kpisData cast.
const anomalies = anomaliesData as AnomalyRow[];

export const anomaliesRouter = Router();

anomaliesRouter.get("/", (req, res) => {
  const parsed = anomalyQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues.map((issue) => issue.message).join(", ") });
    return;
  }
  const { bureau_id, from, to } = parsed.data;

  const filtered = anomalies.filter(
    (row) =>
      (!bureau_id || row.bureau_id === bureau_id) &&
      (!from || row.occurred_at >= from) &&
      (!to || row.occurred_at <= to),
  );

  res.json(filtered);
});
