import { Prisma } from "@prisma/client";
import type { Office } from "@prisma/client";
import { getOffices } from "../../clients/biApi/client";
import { bulkUpsert } from "../../lib/bulkUpsert";
import { prisma } from "../../lib/prisma";

// Read side for module B's office-assignment picker/filter (and any future
// consumer) — a plain, unfiltered, unpaginated list. The office list itself
// barely ever changes (same reasoning already used to justify syncing it
// once at startup instead of polling, above), and even at La Poste's real
// 1000+-office scale, a flat fetch is cheap; region-grouping/search for a
// picker is a UI-layer concern, not something this endpoint needs to bake in.
export async function listOffices(): Promise<Office[]> {
  return prisma.office.findMany({ orderBy: { name: "asc" } });
}

// dashboard.controller.ts's office-view existence check — a plain lookup,
// null when the id doesn't exist rather than throwing, so the caller
// decides the response (404 vs. something else).
export async function getOfficeById(id: string): Promise<Office | null> {
  return prisma.office.findUnique({ where: { id } });
}

export async function syncOfficesFromBiApi(): Promise<void> {
  const offices = await getOffices();

  await bulkUpsert({
    table: "Office",
    conflictColumns: ["id"],
    insertColumns: ["id", "name", "region"],
    updateColumns: ["name", "region"],
    rows: offices.map((office) => Prisma.sql`${office.id}, ${office.name}, ${office.region}`),
  });
}
