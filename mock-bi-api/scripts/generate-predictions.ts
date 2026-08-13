// Generates mock-bi-api/src/data/predictions.json — run once. Re-run manually (`npm run generate:predictions`) if
// the underlying story/data needs to change; the server never regenerates this on its own.
//
// 100 offices (matching generate-bureaus.ts's bureau-001..bureau-100) x 180 forward daily rows (6 months, module J)
// x 3 predicted metrics (clients_count, revenue, ops_count) — field names match API-CONTRACT.md's /predictions row
// exactly. Daily is the base generated grain here too (same "finest generated grain, aggregate on read" pattern as
// /kpis) — predictions.route.ts derives monthly/yearly from these at request time via aggregatePredictionRows.ts.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { formatDateOnly } from "./lib/date";
import {
  archetypeForOffice,
  computeDailyBaseline,
  HISTORICAL_DAYS,
  officeIdForIndex,
  PREDICTION_FORECAST_DAYS,
  TOTAL_OFFICES,
} from "./lib/officeArchetypes";
import { computeConfidenceHalfWidth, officeHasConfidenceBand, type PredictionMetricKey } from "./lib/predictionConfidence";

interface PredictionRow {
  period_start: string;
  bureau_id: string;
  metric: PredictionMetricKey;
  predicted_value: number;
  confidence_low: number | null;
  confidence_high: number | null;
}

const METRICS: PredictionMetricKey[] = ["clients_count", "revenue", "ops_count"];

function generatePredictions(): PredictionRow[] {
  // dayOffset HISTORICAL_DAYS is "today" — generate-kpis.ts's history ends
  // at dayOffset HISTORICAL_DAYS-1 ("yesterday"), so the forecast picks up
  // immediately after with no gap or overlap in the continuous timeline
  // computeDailyBaseline extrapolates over.
  const forecastStart = new Date();

  const rows: PredictionRow[] = [];

  for (let officeIndex = 1; officeIndex <= TOTAL_OFFICES; officeIndex++) {
    const officeId = officeIdForIndex(officeIndex);
    const archetype = archetypeForOffice(officeIndex);
    const hasConfidence = officeHasConfidenceBand(officeIndex);

    for (let forecastDay = 0; forecastDay < PREDICTION_FORECAST_DAYS; forecastDay++) {
      const dayOffset = HISTORICAL_DAYS + forecastDay;
      const periodStart = new Date(forecastStart);
      periodStart.setDate(periodStart.getDate() + forecastDay);
      const periodStartStr = formatDateOnly(periodStart);

      const day = computeDailyBaseline(officeIndex, archetype, dayOffset);
      const predictedByMetric: Record<PredictionMetricKey, number> = {
        clients_count: day.clients,
        revenue: day.revenue,
        ops_count: day.ops,
      };

      for (const metric of METRICS) {
        const predictedValue = predictedByMetric[metric];
        let confidenceLow: number | null = null;
        let confidenceHigh: number | null = null;
        if (hasConfidence) {
          const halfWidth = computeConfidenceHalfWidth(officeIndex, metric, dayOffset, predictedValue);
          confidenceLow = Math.round((predictedValue - halfWidth) * 100) / 100;
          confidenceHigh = Math.round((predictedValue + halfWidth) * 100) / 100;
        }

        rows.push({
          period_start: periodStartStr,
          bureau_id: officeId,
          metric,
          predicted_value: predictedValue,
          confidence_low: confidenceLow,
          confidence_high: confidenceHigh,
        });
      }
    }
  }

  return rows;
}

const predictions = generatePredictions();
const outputPath = join(__dirname, "..", "src", "data", "predictions.json");
writeFileSync(outputPath, `${JSON.stringify(predictions, null, 2)}\n`);
console.log(`Generated ${predictions.length} prediction rows -> ${outputPath}`);
