import { Prisma, type Anomaly } from "@prisma/client";
import { getAnomalies } from "../../clients/biApi/client";
import type { AnomalyRow } from "../../clients/biApi/client.schemas";
import { env } from "../../config/env";
import { bulkUpsert } from "../../lib/bulkUpsert";
import { formatDateOnly, subtractDays } from "../../lib/date";
import { resolvePagination } from "../../lib/pagination";
import { prisma } from "../../lib/prisma";
import { ANOMALY_SCORE_CUTOFF } from "./anomaly.constants";

// Upsert by id — Anomaly.id IS the BI/ML side's own external id, same
// pattern as Office (conventions.md's Naming section). Rows below the
// pre-filter cutoff are discarded before ever reaching the database (module
// H: "never shown, never analyzed" — not a display-time filter).
//
// updateColumns deliberately only ever touches officeId/occurredAt/
// anomalyScore/details — never description/severity/patternInsight/
// analysisStatus. Those are module I's async analysis fields, written
// later; a re-poll of an already-seen anomaly id must not clobber a
// completed analysis.
export async function upsertAnomalies(rows: AnomalyRow[]): Promise<void> {
  const passing = rows.filter((row) => row.anomalyScore >= ANOMALY_SCORE_CUTOFF);

  await bulkUpsert({
    table: "Anomaly",
    conflictColumns: ["id"],
    insertColumns: ["id", "officeId", "occurredAt", "anomalyScore", "details"],
    updateColumns: ["officeId", "occurredAt", "anomalyScore", "details"],
    rows: passing.map(
      // details is jsonb — needs an explicit cast; Prisma's raw-query
      // parameter binding has no schema context to infer it the way the
      // normal upsert()/create() API does.
      (row) => Prisma.sql`
        ${row.id}, ${row.officeId}, ${new Date(row.occurredAt)}, ${row.anomalyScore}, ${JSON.stringify(row.details)}::jsonb
      `,
    ),
  });
}

// One-time full historical backfill (module F, module J's 2-year mock
// history) — both from/to are optional per API-CONTRACT.md, omitted
// entirely to get the full range.
export async function backfillAnomalyHistory(): Promise<void> {
  const rows = await getAnomalies({});
  await upsertAnomalies(rows);
}

// Recurring rolling-window refresh, matching ANOMALIES_POLL_CRON's 2-minute
// cadence. Window size is idempotent slack for late-arriving analysis on
// the BI/ML side and our own downtime, not a freshness requirement — see
// config/env.ts.
export async function refreshAnomalyRollingWindow(): Promise<void> {
  const to = new Date();
  const from = subtractDays(to, env.ANOMALY_ROLLING_WINDOW_DAYS - 1);
  const rows = await getAnomalies({ from: formatDateOnly(from), to: formatDateOnly(to) });
  await upsertAnomalies(rows);
}

export interface ListAnomaliesParams {
  officeId?: string;
  page?: number;
  pageSize?: number;
}

// Module E: "most-recent-first by default" — a fixed orderBy, no sortBy
// param, matching refinement.md's documented scope (only an office filter
// is called for, not a general-purpose sortable table like Users).
//
// Only analysisStatus=COMPLETED rows are ever returned — module I: "the
// anomaly simply doesn't appear in the list or anywhere else until
// analysis actually completes." A still-PENDING row exists in the DB
// (ingested by the poll job) but stays invisible until analyzeAnomaly()
// fills in its description/severity.
export async function listAnomalies(
  params: ListAnomaliesParams,
): Promise<{ anomalies: Anomaly[]; total: number; page: number; pageSize: number }> {
  const { page, pageSize, skip, take } = resolvePagination(params);
  const where: Prisma.AnomalyWhereInput = {
    analysisStatus: "COMPLETED",
    ...(params.officeId ? { officeId: params.officeId } : {}),
  };

  const [anomalies, total] = await Promise.all([
    prisma.anomaly.findMany({ where, orderBy: { occurredAt: "desc" }, skip, take }),
    prisma.anomaly.count({ where }),
  ]);

  return { anomalies, total, page, pageSize };
}

// Same "invisible until analyzed" rule as listAnomalies — a still-PENDING
// id returns null (the controller turns that into a 404), not a partial
// row with null description/severity.
export async function getAnomalyById(id: string): Promise<Anomaly | null> {
  return prisma.anomaly.findFirst({ where: { id, analysisStatus: "COMPLETED" } });
}
