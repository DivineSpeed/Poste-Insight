import { getBucketStart, type Granularity } from "./periodBucket";

export interface PredictionRow {
  period_start: string;
  bureau_id: string;
  metric: string;
  predicted_value: number;
  confidence_low: number | null;
  confidence_high: number | null;
}

// Groups the generator's daily rows up to the requested bucket (monthly/yearly), per office+metric.
// predicted_value sums across the bucket — safe and exact (linearity of expectation: the sum of daily
// point-forecasts equals the point-forecast of the sum, regardless of day-to-day correlation), the same
// "SUM is the safe aggregate" reasoning aggregateKpiRows.ts already applies to clients_count/revenue/ops_count.
//
// Confidence bounds do NOT sum the same way. Naive summing scales the band linearly with the number of days
// folded in; real uncertainty compounds roughly with sqrt(day count) under (approximately) independent daily
// error. Combined here as sqrt(sum of daily half-width^2) around the summed predicted_value instead — the
// standard error-propagation rule for a sum of near-independent quantities.
//
// Deliberately stricter than aggregateKpiRows.ts's average() helper: this rule nulls the whole bucket's band if
// ANY day inside it lacks confidence data, not just when every day lacks it. Silently combining only the known
// days would understate the bucket's true uncertainty rather than honestly omit it.
export function aggregatePredictionRows(rows: PredictionRow[], granularity: Granularity): PredictionRow[] {
  if (granularity === "daily") {
    return rows;
  }

  const buckets = new Map<string, PredictionRow[]>();
  for (const row of rows) {
    const bucketStart = getBucketStart(row.period_start, granularity);
    const key = `${row.bureau_id}|${row.metric}|${bucketStart}`;
    const bucketRows = buckets.get(key) ?? [];
    bucketRows.push(row);
    buckets.set(key, bucketRows);
  }

  const aggregated: PredictionRow[] = [];
  for (const [key, bucketRows] of buckets) {
    const [bureauId, metric] = key.split("|");
    const bucketStart = getBucketStart(bucketRows[0].period_start, granularity);

    const predictedValue = Math.round(bucketRows.reduce((sum, r) => sum + r.predicted_value, 0) * 100) / 100;

    const halfWidths = bucketRows
      .map((r) => (r.confidence_low !== null && r.confidence_high !== null ? (r.confidence_high - r.confidence_low) / 2 : null))
      .filter((halfWidth): halfWidth is number => halfWidth !== null);

    let confidenceLow: number | null = null;
    let confidenceHigh: number | null = null;
    if (halfWidths.length === bucketRows.length) {
      const combinedHalfWidth = Math.sqrt(halfWidths.reduce((sum, halfWidth) => sum + halfWidth * halfWidth, 0));
      confidenceLow = Math.round((predictedValue - combinedHalfWidth) * 100) / 100;
      confidenceHigh = Math.round((predictedValue + combinedHalfWidth) * 100) / 100;
    }

    aggregated.push({
      period_start: bucketStart,
      bureau_id: bureauId,
      metric,
      predicted_value: predictedValue,
      confidence_low: confidenceLow,
      confidence_high: confidenceHigh,
    });
  }

  return aggregated;
}
