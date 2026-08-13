// Per-day confidence-band generation for generate-predictions.ts. Kept
// separate from officeArchetypes.ts since it's prediction-specific (KPIs
// have no confidence concept at all) — same "own file once the concern is
// genuinely distinct" reasoning already applied elsewhere in this package.
import { pseudoVariation } from "./pseudoVariation";

// mock-bi-api speaks the coworker's own wire vocabulary (conventions.md's
// Naming section) — API-CONTRACT.md's /predictions `metric` field is
// lowercase snake_case (`clients_count` | `revenue` | `ops_count`), not the
// backend's own PredictionMetric enum values.
export type PredictionMetricKey = "clients_count" | "revenue" | "ops_count";

// Which offices get a confidence band at all — module J: "Predictions both
// with and without confidence_low/confidence_high... exercises D's 'no
// confidence interval available' fallback." Tied to the office, not a
// per-metric split: a real forecasting model either has enough history to
// estimate uncertainty for an office or it doesn't, for all of its outputs.
export function officeHasConfidenceBand(officeIndex: number): boolean {
  return officeIndex % 8 !== 0;
}

const BASE_RELATIVE_HALF_WIDTH = 0.12; // ~12% of predicted_value

// pseudoVariation only takes two numeric inputs — this offset is how the
// metric distinguishes itself from the (officeIndex, dayOffset) pair
// already used elsewhere, so the three metrics don't share identical
// jitter for the same office/day.
const METRIC_VARIATION_OFFSET: Record<PredictionMetricKey, number> = {
  clients_count: 0,
  revenue: 1000,
  ops_count: 2000,
};

// A day's confidence half-width (predicted_value ± this) — a jittered
// fraction of that day's own predicted value (0.8x-1.2x of the ~12% base)
// rather than a mechanically uniform percentage.
export function computeConfidenceHalfWidth(
  officeIndex: number,
  metric: PredictionMetricKey,
  dayOffset: number,
  predictedValue: number,
): number {
  const jitter = 0.8 + 0.4 * pseudoVariation(officeIndex + METRIC_VARIATION_OFFSET[metric], dayOffset);
  return Math.round(predictedValue * BASE_RELATIVE_HALF_WIDTH * jitter * 100) / 100;
}
