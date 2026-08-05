import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../lib/prisma";
import { resetDatabase } from "../../test/resetDatabase";
import { listOffices, syncOfficesFromBiApi } from "./office.service";

describe("listOffices", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("returns every office sorted by name, including one with a null region", async () => {
    await prisma.office.createMany({
      data: [
        { id: "office-z", name: "Zeta Office", region: "South" },
        { id: "office-a", name: "Alpha Office", region: null },
        { id: "office-m", name: "Mu Office", region: "North" },
      ],
    });

    const offices = await listOffices();

    expect(offices.map((o) => o.id)).toEqual(["office-a", "office-m", "office-z"]);
    expect(offices.find((o) => o.id === "office-a")?.region).toBeNull();
  });
});

describe("syncOfficesFromBiApi", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("creates all offices from the BI/ML API on first sync", async () => {
    await syncOfficesFromBiApi();

    const offices = await prisma.office.findMany();
    expect(offices).toHaveLength(100);
  });

  it("is idempotent — a second sync doesn't duplicate rows", async () => {
    await syncOfficesFromBiApi();
    await syncOfficesFromBiApi();

    const offices = await prisma.office.findMany();
    expect(offices).toHaveLength(100);
  });

  // This is the exact scenario that would have caught the Office.id bug
  // (originally `@default(cuid())`, which would have generated a fresh id
  // on every sync instead of matching the existing row by the BI/ML side's
  // external id) — see conventions.md's Naming section.
  it("updates an existing office's fields on re-sync instead of duplicating it", async () => {
    await syncOfficesFromBiApi();

    await prisma.office.update({
      where: { id: "bureau-001" },
      data: { name: "Stale Name", region: "Nowhere" },
    });

    await syncOfficesFromBiApi();

    const offices = await prisma.office.findMany();
    expect(offices).toHaveLength(100);

    const office = await prisma.office.findUniqueOrThrow({ where: { id: "bureau-001" } });
    expect(office.name).toBe("Bureau de Poste Tunis 1");
    expect(office.region).toBe("Tunis");
  });
});
