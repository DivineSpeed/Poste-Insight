// Generates mock-bi-api/src/data/anomalies.json — run once. Re-run manually (`npm run generate:anomalies`) if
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
import { archetypeForOffice, officeIdForIndex, REGIONS, TOTAL_OFFICES, type OfficeArchetype } from "./lib/officeArchetypes";
import { pseudoVariation } from "./lib/pseudoVariation";

// Anomalies deliberately use their OWN window, independent of officeArchetypes.
// ts's HISTORICAL_DAYS (2 years, KPI/predictions-scoped): module I's
// pattern-insight only ever looks back 30 days (anomaly.constants.ts's
// PATTERN_HISTORY_WINDOW_DAYS), so an anomaly older than that contributes
// nothing but extra UI-list volume. ~4 months keeps every archetype's story
// intact (recurring offices still get several hits inside any 30-day
// lookback) while landing the total generated count in a range someone can
// actually scan through in the UI, not just a KPI-scale dataset.
const ANOMALY_HISTORICAL_DAYS = 120;

// One event roughly every 200 days for an office with no special anomaly
// story — sparse, not absent (module J: "the rest randomized within
// realistic bounds").
const BASELINE_ANOMALY_PROBABILITY = 1 / 200;
const ISOLATED_OFFICE_DAY_OFFSETS = [20, 60, 100];

const OPERATION_TYPES = ["deposit", "withdrawal", "transfer", "parcel_pickup", "bill_payment"] as const;
const CHANNELS = ["counter", "atm", "online"] as const;
const STATUSES = ["completed", "under_review", "reversed"] as const;

interface AnomalyRow {
  id: string;
  occurred_at: string;
  bureau_id: string;
  anomaly_score: number;
  details: Record<string, unknown>;
}

// RECURRING_ANOMALY offices each get a fixed operation_type — one real,
// consistent signature per office (module J: "each with its own distinct
// signature"), derived from officeIndex rather than a hardcoded per-office
// table, so it generalizes automatically as the archetype rule itself
// changes.
function recurringOperationType(officeIndex: number): (typeof OPERATION_TYPES)[number] {
  return OPERATION_TYPES[officeIndex % OPERATION_TYPES.length];
}

// Every non-empty case now gets a consistent baseline (operation_type,
// channel, agent_id, status) plus operation-shape-specific fields — fixes
// the old 1/3-empty, 1-3-random-keys inconsistency real output review
// surfaced. Empty stays as a deliberate rare edge case (API-CONTRACT.md:
// "can be {} if nothing else is available"), just much rarer now.
function buildDetails(officeIndex: number, dayOffset: number, globalSeq: number, archetype: OfficeArchetype): Record<string, unknown> {
  if (globalSeq % 20 === 0) {
    return {};
  }

  const isRecurring = archetype === "RECURRING_ANOMALY";
  const operationType = isRecurring
    ? recurringOperationType(officeIndex)
    : OPERATION_TYPES[Math.floor(pseudoVariation(officeIndex, dayOffset) * OPERATION_TYPES.length)];
  const channel = CHANNELS[Math.floor(pseudoVariation(dayOffset, officeIndex) * CHANNELS.length)];
  // Recurring offices draw from a narrow 3-agent pool — the same handful of
  // agents keep showing up, a real repeat-offender story for the pattern-
  // insight to notice; everyone else draws from a wider 20-agent pool.
  const agentId = `agent-${officeIndex}-${dayOffset % (isRecurring ? 3 : 20)}`;
  const status = STATUSES[Math.floor(pseudoVariation(dayOffset + 11, officeIndex + 11) * STATUSES.length)];
  const base = { operation_type: operationType, channel, agent_id: agentId, status };

  if (operationType === "parcel_pickup") {
    const parcelWeightKg = Math.round(pseudoVariation(officeIndex + 2, dayOffset + 2) * 29 * 10) / 10 + 1;
    const declaredValue = Math.round(pseudoVariation(officeIndex + 3, dayOffset + 3) * 800 * 100) / 100;
    const destinationRegion = REGIONS[Math.floor(pseudoVariation(officeIndex + 4, dayOffset + 4) * REGIONS.length)];
    return { ...base, parcel_weight_kg: parcelWeightKg, declared_value: declaredValue, destination_region: destinationRegion };
  }

  // A recurring office's amount is scaled by its own multiplier — part of
  // that office's distinct signature, not just a shared random range.
  const amountMultiplier = isRecurring ? 1 + (officeIndex % 5) * 0.4 : 1;
  const previousBalance = Math.round(pseudoVariation(officeIndex + 1, dayOffset + 1) * 20000 * 100) / 100;
  const amount = Math.round(pseudoVariation(officeIndex + 5, dayOffset + 5) * 5000 * amountMultiplier * 100) / 100;
  const signedAmount = operationType === "withdrawal" ? -amount : amount;
  const newBalance = Math.round((previousBalance + signedAmount) * 100) / 100;
  const durationSeconds = Math.round(30 + pseudoVariation(officeIndex + 6, dayOffset + 6) * 570);

  return { ...base, amount, previous_balance: previousBalance, new_balance: newBalance, duration_seconds: durationSeconds };
}

function generateAnomalies(): AnomalyRow[] {
  const today = new Date();
  const historyStart = new Date(today);
  historyStart.setDate(historyStart.getDate() - ANOMALY_HISTORICAL_DAYS);

  const rows: AnomalyRow[] = [];
  let globalSeq = 1;

  for (let officeIndex = 1; officeIndex <= TOTAL_OFFICES; officeIndex++) {
    const officeId = officeIdForIndex(officeIndex);
    const archetype = archetypeForOffice(officeIndex);

    const flaggedDayOffsets: number[] = [];
    if (archetype === "RECURRING_ANOMALY") {
      // Every 7th day for the full window — a real systemic pattern for
      // module I's pattern-insight to find (typically several hits inside
      // any 30-day lookback). Not tied to a real calendar Monday (dayOffset
      // isn't a calendar date at this layer).
      for (let dayOffset = 0; dayOffset < ANOMALY_HISTORICAL_DAYS; dayOffset += 7) {
        flaggedDayOffsets.push(dayOffset);
      }
    } else if (archetype === "ISOLATED_ANOMALY") {
      flaggedDayOffsets.push(...ISOLATED_OFFICE_DAY_OFFSETS);
    } else {
      for (let dayOffset = 0; dayOffset < ANOMALY_HISTORICAL_DAYS; dayOffset++) {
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
        details: buildDetails(officeIndex, dayOffset, globalSeq, archetype),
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
