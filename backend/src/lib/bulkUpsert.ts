import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

export interface BulkUpsertOptions {
  /** Exact Postgres table name — matches the Prisma model name (no @@map anywhere in this schema). */
  table: string;
  /** Column(s) forming the ON CONFLICT target — must match a real unique constraint/index. */
  conflictColumns: string[];
  /** Column names, in the same order as each row's value list. Excludes "id" when generateId is true. */
  insertColumns: string[];
  /** Subset of insertColumns actually touched on conflict — lets a caller protect columns owned by
   * another process from being overwritten on re-upsert. */
  updateColumns: string[];
  /** Each row's value list, in insertColumns order, built by the caller via Prisma.sql — keeps
   * per-field type handling (e.g. an explicit ::jsonb cast) with the caller that knows the types. */
  rows: Prisma.Sql[];
  /** True when the table's id is a local surrogate key with no external id supplied — filled via
   * Postgres's gen_random_uuid(), not Prisma's client-side cuid() default (only applies via the
   * normal, non-raw query API). */
  generateId?: boolean;
  chunkSize?: number;
}

const DEFAULT_CHUNK_SIZE = 1000;

// The one general-purpose multi-row `INSERT ... ON CONFLICT DO UPDATE` every bulk upsert in this
// codebase uses — Prisma has no native bulk-upsert API, and one row-at-a-time upsert() call
// measured 10+ minutes for 73,000 KPI rows vs. under a minute here. See conventions.md's Database
// (Prisma) section.
//
// Parameterized via Prisma.sql/Prisma.join, never $executeRawUnsafe — the only unparameterized
// pieces are table/column names (Prisma.raw), always fixed strings from this codebase's own
// service files, never derived from external API data.
export async function bulkUpsert({
  table,
  conflictColumns,
  insertColumns,
  updateColumns,
  rows,
  generateId = false,
  chunkSize = DEFAULT_CHUNK_SIZE,
}: BulkUpsertOptions): Promise<void> {
  if (rows.length === 0) {
    return;
  }

  const columns = generateId ? ["id", ...insertColumns] : insertColumns;
  const columnList = Prisma.join(columns.map((column) => Prisma.raw(`"${column}"`)));
  const conflictList = Prisma.join(conflictColumns.map((column) => Prisma.raw(`"${column}"`)));
  const updateSet = Prisma.join(updateColumns.map((column) => Prisma.raw(`"${column}" = EXCLUDED."${column}"`)));

  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const valueTuples = chunk.map((row) => (generateId ? Prisma.sql`(gen_random_uuid()::text, ${row})` : Prisma.sql`(${row})`));

    await prisma.$executeRaw`
      INSERT INTO ${Prisma.raw(`"${table}"`)} (${columnList})
      VALUES ${Prisma.join(valueTuples)}
      ON CONFLICT (${conflictList}) DO UPDATE SET ${updateSet}
    `;
  }
}
