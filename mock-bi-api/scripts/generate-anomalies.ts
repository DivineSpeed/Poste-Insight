// Generates mock-bi-api/src/data/anomalies.json — run once, output checked
// into git (module J). Re-run manually (`npm run generate:anomalies`) if
// the underlying story/data needs to change.
//
// Frequency/pattern driven by each office's archetype (module J: "at least
// one office with a recurring/systemic anomaly pattern... at least one
// office with only isolated anomalies... the rest randomized"). Scores
// deliberately span both sides of module H's ~0.5 pre-filter cutoff — the
// mock returns raw, unfiltered scores; discarding sub-cutoff rows is a
// backend/module-H ingestion concern, not mock-bi-api's.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { formatDateOnly } from "./lib/date";
import { archetypeForOffice, HISTORICAL_DAYS, officeIdForIndex, TOTAL_OFFICES } from "./lib/officeArchetypes";
import { pseudoVariation } from "./lib/pseudoVariation";

// One event roughly every 200 days for an office with no special anomaly
// story — sparse, not absent (module J: "the rest randomized within
// realistic bounds").
const BASELINE_ANOMALY_PROBABILITY = 1 / 200;
const ISOLATED_OFFICE_DAY_OFFSETS = [100, 400, 650];

const OPERATION_TYPES = ["deposit", "withdrawal", "transfer", "parcel_pickup", "bill_payment"] as const;
const CHANNELS = ["counter", "atm", "online"] as const;

interface AnomalyRow {
  id: string;
  occurred_at: string;
  bureau_id: string;
  anomaly_score: number;
  details: Record<string, unknown>;
}

// Rich/sparse/empty, cycled by the anomaly's own global sequence number —
// matches API-CONTRACT.md's three documented `details` examples.
function buildDetails(officeIndex: number, dayOffset: number, globalSeq: number): Record<string, unknown> {
  const variant = globalSeq % 3;
  if (variant === 0) {
    return {};
  }
  const operationType = OPERATION_TYPES[Math.floor(pseudoVariation(officeIndex, dayOffset) * OPERATION_TYPES.length)];
  if (variant === 1) {
    return { operation_type: operationType };
  }
  const channel = CHANNELS[Math.floor(pseudoVariation(dayOffset, officeIndex) * CHANNELS.length)];
  const amount = Math.round(pseudoVariation(officeIndex + 1, dayOffset + 1) * 5000 * 100) / 100;
  return { operation_type: operationType, amount, channel, agent_id: `agent-${officeIndex}-${dayOffset % 20}` };
}

function generateAnomalies(): AnomalyRow[] {
  const today = new Date();
  const historyStart = new Date(today);
  historyStart.setDate(historyStart.getDate() - HISTORICAL_DAYS);

  const rows: AnomalyRow[] = [];
  let globalSeq = 1;

  for (let officeIndex = 1; officeIndex <= TOTAL_OFFICES; officeIndex++) {
    const officeId = officeIdForIndex(officeIndex);
    const archetype = archetypeForOffice(officeIndex);

    const flaggedDayOffsets: number[] = [];
    if (archetype === "RECURRING_ANOMALY") {
      // Every 7th day for the full history — a real systemic pattern for
      // module I's future pattern-insight to find. Not tied to a real
      // calendar Monday (dayOffset isn't a calendar date at this layer).
      for (let dayOffset = 0; dayOffset < HISTORICAL_DAYS; dayOffset += 7) {
        flaggedDayOffsets.push(dayOffset);
      }
    } else if (archetype === "ISOLATED_ANOMALY") {
      flaggedDayOffsets.push(...ISOLATED_OFFICE_DAY_OFFSETS);
    } else {
      for (let dayOffset = 0; dayOffset < HISTORICAL_DAYS; dayOffset++) {
        if (pseudoVariation(officeIndex, dayOffset + 1000) < BASELINE_ANOMALY_PROBABILITY) {
          flaggedDayOffsets.push(dayOffset);
        }
      }
    }

    for (const dayOffset of flaggedDayOffsets) {
      const occurredAt = new Date(historyStart);
      occurredAt.setDate(occurredAt.getDate() + dayOffset);

      // Spans both sides of the ~0.5 cutoff (module H/J edge case).
      const anomalyScore = Math.round((0.2 + 0.78 * pseudoVariation(officeIndex, dayOffset * 7 + 3)) * 100) / 100;

      rows.push({
        id: `ANM${String(globalSeq).padStart(5, "0")}`,
        occurred_at: formatDateOnly(occurredAt),
        bureau_id: officeId,
        anomaly_score: anomalyScore,
        details: buildDetails(officeIndex, dayOffset, globalSeq),
      });
      globalSeq += 1;
    }
  }

  return rows;
}

const anomalies = generateAnomalies();
const outputPath = join(__dirname, "..", "src", "data", "anomalies.json");
writeFileSync(outputPath, `${JSON.stringify(anomalies, null, 2)}\n`);
console.log(`Generated ${anomalies.length} anomalies -> ${outputPath}`);
