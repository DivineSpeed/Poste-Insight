// Deliberate per-office "story" archetypes (module J: "not pure
// randomization... every feature has something real to show"). Assigned by
// office index (1-based, matching bureau-001.. naming in
// generate-bureaus.ts) so every generator (kpis, anomalies, and later
// predictions) agrees on which office plays which role without passing
// state between scripts.
import { pseudoVariation } from "./pseudoVariation";

export type OfficeArchetype = "TOP_PERFORMER" | "DECLINING" | "RECURRING_ANOMALY" | "ISOLATED_ANOMALY" | "BASELINE";

// Single source of truth for office count and id format — generate-bureaus.ts,
// generate-kpis.ts, and generate-anomalies.ts all need to agree on exactly
// the same set of office ids without redeclaring either independently.
export const TOTAL_OFFICES = 100;

export function officeIdForIndex(officeIndex: number): string {
  return `bureau-${String(officeIndex).padStart(3, "0")}`;
}

// Tunisia's 24 governorates — shared by generate-bureaus.ts (office region)
// and generate-anomalies.ts (a parcel_pickup anomaly's destination_region),
// so both reference the same real-world list instead of two independently
// typed copies.
export const REGIONS = [
  "Tunis",
  "Ariana",
  "Ben Arous",
  "Manouba",
  "Nabeul",
  "Zaghouan",
  "Bizerte",
  "Béja",
  "Jendouba",
  "Le Kef",
  "Siliana",
  "Kairouan",
  "Kasserine",
  "Sidi Bouzid",
  "Sousse",
  "Monastir",
  "Mahdia",
  "Sfax",
  "Gafsa",
  "Tozeur",
  "Kébili",
  "Gabès",
  "Médenine",
  "Tataouine",
] as const;

// RECURRING_ANOMALY is a generalized rule (~9 of 100 offices), not one
// hardcoded example — each recurring office still gets its own distinct
// details signature (generate-anomalies.ts's buildDetails), so the pattern
// reads as several independent real stories, not one office copy-pasted.
// ISOLATED_ANOMALY stays a fixed, explicit small handful (its point is
// contrast with the recurring pattern, not volume, so it doesn't scale the
// same way).
export function archetypeForOffice(officeIndex: number): OfficeArchetype {
  if (officeIndex === 1) return "TOP_PERFORMER";
  if (officeIndex === 2) return "DECLINING";
  if (officeIndex === 4 || officeIndex === 54) return "ISOLATED_ANOMALY";
  if (officeIndex % 12 === 3) return "RECURRING_ANOMALY";
  return "BASELINE";
}

export interface DailyKpiBaseline {
  clients: number;
  ops: number;
  revenue: number;
  waitMin: number;
  processingMin: number;
  parcelVolume: number;
  avgParcelDelayDays: number;
  delayedParcelCount: number;
  agents: number;
  complaintsCount: number;
}

// Total generated historical span — 2 years, per module J. Exported so
// generate-kpis.ts anchors its own window to this without redeclaring the
// literal. generate-anomalies.ts deliberately does NOT use this anymore —
// see its own ANOMALY_HISTORICAL_DAYS: anomalies older than module I's
// 30-day pattern-lookback window contribute nothing but UI volume, so they
// use a shorter, independent window instead of riding KPI's 2-year one.
export const HISTORICAL_DAYS = 730;

// Forward forecast span — 6 months, per module J. Own independent constant
// (not derived from HISTORICAL_DAYS) since it's a forward window, not a
// lookback one — generate-predictions.ts anchors to this the same way
// generate-kpis.ts anchors to HISTORICAL_DAYS.
export const PREDICTION_FORECAST_DAYS = 180;

// One pure function producing a full day's raw KPI facts for one office.
// `dayOffset` is a plain 0-based index into the generated span (0..729 for
// history, continuing 730..909 for the forecast window) rather than a
// calendar date — date mapping is the generator script's own concern (see
// generate-kpis.ts/generate-predictions.ts). Kept general enough that
// generate-predictions.ts reuses it unmodified past dayOffset 729:
// trendFraction keeps extrapolating the same archetype growth curve,
// weekdayIndex/variation keep cycling the same way — no discontinuity at
// the history/forecast boundary, since dayOffset is just an incrementing
// index throughout.
export function computeDailyBaseline(officeIndex: number, archetype: OfficeArchetype, dayOffset: number): DailyKpiBaseline {
  const trendFraction = dayOffset / (HISTORICAL_DAYS - 1);
  const weekdayIndex = dayOffset % 7;
  // Two days in each 7-day cycle are deliberately quieter, giving trend
  // charts a real weekly rhythm — not tied to real calendar weekends, since
  // dayOffset isn't a calendar date at this layer.
  const weekdayFactor = weekdayIndex === 5 || weekdayIndex === 6 ? 0.6 : 1;
  const variation = 0.9 + 0.2 * pseudoVariation(officeIndex, dayOffset);

  let sizeMult = 1;
  let growth = 1;
  let qualityMult = 1;
  if (archetype === "TOP_PERFORMER") {
    sizeMult = 1.6;
    growth = 1 + 0.3 * trendFraction;
    qualityMult = 0.5;
  } else if (archetype === "DECLINING") {
    growth = 1 - 0.45 * trendFraction;
  }

  const baseClients = 120 + ((officeIndex * 7) % 180);
  const clients = Math.round(baseClients * sizeMult * growth * weekdayFactor * variation);
  const ops = Math.round(clients * 1.6);
  const revenuePerClient = 60 + ((officeIndex * 3) % 40);
  const revenue = Math.round(clients * revenuePerClient * 100) / 100;

  const waitMin = Math.round((5 + (officeIndex % 10)) * qualityMult * 10) / 10;
  const processingMin = Math.round((3 + (officeIndex % 6)) * qualityMult * 10) / 10;

  const baseParcelVolume = 30 + ((officeIndex * 5) % 120);
  const parcelVolume = Math.round(baseParcelVolume * sizeMult * growth * variation);
  const delayRate = (0.05 + (officeIndex % 10) * 0.01) * qualityMult;
  const delayedParcelCount = Math.round(parcelVolume * delayRate);
  const avgParcelDelayDays = Math.round((0.5 + (officeIndex % 5) * 0.3) * qualityMult * 10) / 10;

  const agents = 3 + (officeIndex % 8);
  const complaintRate = (0.01 + (officeIndex % 5) * 0.005) * qualityMult;
  const complaintsCount = Math.round(clients * complaintRate);

  return { clients, ops, revenue, waitMin, processingMin, parcelVolume, avgParcelDelayDays, delayedParcelCount, agents, complaintsCount };
}

// Exercises API-CONTRACT.md's "null if clients_count is 0" edge case — one
// deterministic day per office, spread across the year via office index so
// it isn't the same calendar day for everyone.
export function isZeroActivityDay(officeIndex: number, dayOffset: number): boolean {
  return dayOffset === (officeIndex * 13) % HISTORICAL_DAYS;
}

// Every 10th office doesn't track complaints at all (API-CONTRACT.md:
// "null if not tracked at office level" — distinct from "0 complaints").
export function officeTracksComplaints(officeIndex: number): boolean {
  return officeIndex % 10 !== 0;
}
