import { Router } from "express";
import predictionsData from "../data/predictions.json";
import { aggregatePredictionRows, type PredictionRow } from "../lib/aggregatePredictionRows";
import { predictionQuerySchema } from "../lib/dateRangeQuery";

// Explicit cast, not relying on TS's structural inference over the generated JSON literal — see kpis.route.ts's own
// comment for why (type-checked ESLint rules resolving the import as an error type otherwise).
const predictions = predictionsData as PredictionRow[];

export const predictionsRouter = Router();

predictionsRouter.get("/", (req, res) => {
  const parsed = predictionQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues.map((issue) => issue.message).join(", ") });
    return;
  }
  const { bureau_id, metric, from, to, granularity } = parsed.data;

  const filtered = predictions.filter(
    (row) =>
      (!bureau_id || row.bureau_id === bureau_id) &&
      (!metric || row.metric === metric) &&
      row.period_start >= from &&
      row.period_start <= to,
  );

  res.json(aggregatePredictionRows(filtered, granularity));
});
