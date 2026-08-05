import type { Office } from "@prisma/client";
import { getOffices } from "../../clients/biApi/client";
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

export async function syncOfficesFromBiApi(): Promise<void> {
  const offices = await getOffices();

  await Promise.all(
    offices.map((office) =>
      prisma.office.upsert({
        where: { id: office.id },
        create: office,
        update: { name: office.name, region: office.region },
      }),
    ),
  );
}
