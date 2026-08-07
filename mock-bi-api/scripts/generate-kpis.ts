// Generates mock-bi-api/src/data/kpis.json — run once, output checked into
// git (module J: "static, pre-generated JSON... never computed live per
// request"). Re-run manually (`npm run generate:kpis`) if the underlying
// story/data needs to change; the server never regenerates this on its own.
//
// 100 offices (matching generate-bureaus.ts's bureau-001..bureau-100) × 730
// daily rows (2 years, module J). Field names match API-CONTRACT.md's
// /kpis row exactly.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { formatDateOnly } from "./lib/date";
import {
  archetypeForOffice,
  computeDailyBaseline,
  HISTORICAL_DAYS,
  isZeroActivityDay,
  officeIdForIndex,
  officeTracksComplaints,
  TOTAL_OFFICES,
} from "./lib/officeArchetypes";

interface KpiRow {
  period_start: string;
  bureau_id: string;
  clients_count: number;
  ops_count: number;
  revenue: number;
  avg_wait_time_min: number | null;
  avg_processing_time_min: number | null;
  parcel_volume: number;
  avg_parcel_delay_days: number | null;
  delayed_parcel_count: number;
  active_agents_count: number;
  complaints_count: number | null;
}

function generateKpis(): KpiRow[] {
  const today = new Date();
  // dayOffset 0 = the oldest generated day, dayOffset HISTORICAL_DAYS-1 =
  // yesterday — "today" itself is deliberately excluded since a partial,
  // still-accumulating day isn't a meaningful historical fact yet.
  const historyStart = new Date(today);
  historyStart.setDate(historyStart.getDate() - HISTORICAL_DAYS);

  const rows: KpiRow[] = [];

  for (let officeIndex = 1; officeIndex <= TOTAL_OFFICES; officeIndex++) {
    const officeId = officeIdForIndex(officeIndex);
    const archetype = archetypeForOffice(officeIndex);
    const tracksComplaints = officeTracksComplaints(officeIndex);

    for (let dayOffset = 0; dayOffset < HISTORICAL_DAYS; dayOffset++) {
      const periodStart = new Date(historyStart);
      periodStart.setDate(periodStart.getDate() + dayOffset);

      if (isZeroActivityDay(officeIndex, dayOffset)) {
        rows.push({
          period_start: formatDateOnly(periodStart),
          bureau_id: officeId,
          clients_count: 0,
          ops_count: 0,
          revenue: 0,
          avg_wait_time_min: null,
          avg_processing_time_min: null,
          parcel_volume: 0,
          avg_parcel_delay_days: null,
          delayed_parcel_count: 0,
          active_agents_count: computeDailyBaseline(officeIndex, archetype, dayOffset).agents,
          complaints_count: tracksComplaints ? 0 : null,
        });
        continue;
      }

      const day = computeDailyBaseline(officeIndex, archetype, dayOffset);
      rows.push({
        period_start: formatDateOnly(periodStart),
        bureau_id: officeId,
        clients_count: day.clients,
        ops_count: day.ops,
        revenue: day.revenue,
        avg_wait_time_min: day.waitMin,
        avg_processing_time_min: day.processingMin,
        parcel_volume: day.parcelVolume,
        avg_parcel_delay_days: day.avgParcelDelayDays,
        delayed_parcel_count: day.delayedParcelCount,
        active_agents_count: day.agents,
        complaints_count: tracksComplaints ? day.complaintsCount : null,
      });
    }
  }

  return rows;
}

const kpis = generateKpis();
const outputPath = join(__dirname, "..", "src", "data", "kpis.json");
writeFileSync(outputPath, `${JSON.stringify(kpis, null, 2)}\n`);
console.log(`Generated ${kpis.length} KPI rows -> ${outputPath}`);
